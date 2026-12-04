// The chat eval runner (#346): each fixed conversation goes through the real chat store and chat loop (#327) with a
// client that answers like `runtime.ai.chat`, and the one-shot calls (router, second opinion) through `ask`. Every
// sentence goes through the app's own checks. Nothing here talks to the network: the owner's script gives it Claude,
// the tests give it scripted answers.
import { createChatStore } from '../../../features/chat/chatStore'
import { CAREER_HELLO, CUT_OFF, FALLBACK, FALLBACK_RETURNER } from '../../../features/chat/copy'
import { createRepo } from '../../../model/repo'
import type { Block, Message } from '../../../model/types'
import { localRuntime } from '../../../runtime/local'
import type { ChatRequest, ChatResult, Runtime } from '../../../runtime/types'
import { aCoachMessage, aConversation } from '../../builders'
import { parseAnswer, says, type Ask } from '../harness'
import { chatConversations, JOB_FIT, type ChatConversation } from './conversations'

/** Answers one chat request as `runtime.ai.chat` does: text, tool calls, and why it stopped. */
export type ChatClient = (req: ChatRequest) => Promise<ChatResult>

/** What one question came to. */
export interface TurnResult {
  conversation: string
  words: string
  ordinary: boolean
  /** Sentences shown that cite a fact (sentences about the person that passed). */
  passed: number
  /** Sentences shown that cite nothing. */
  plain: number
  /** Sentences dropped, by the rule they failed. `says-more` is the classifier (#329); the rest are line rules (#328). */
  replaced: Record<string, number>
  /** The narrower-question fallback replaced the answer (#330). */
  fallback: boolean
  /** Cards the reply showed, by type. */
  cards: string[]
  /** Claude chat calls and the tool calls they asked for. */
  calls: number
  toolCalls: number
  /** The shown sentences, so the owner can read what the checks kept. */
  shown: string[]
  error?: string
}

export interface ChatRun {
  turns: TurnResult[]
}

/** The totals the targets are read from (PRD 12.2). */
export interface ChatSummary {
  /** Sentences about the person in answers to ordinary questions: passed plus replaced. */
  about: number
  passed: number
  replacedByLine: number
  replacedByClassifier: number
  /** passed / about; 1 when there were none. */
  passRate: number
  ordinary: number
  /** Ordinary questions that got a real answer: no fallback, no error, and something shown. */
  answered: number
  answerRate: number
  /** Shown sentences that cite a fact, of all shown sentences. */
  markerRate: number
  /** The most tool calls in one turn, and the median Claude calls per turn. */
  maxToolCalls: number
  medianCalls: number
  /** The answer rate on ordinary questions, per conversation (#457): a route whose true words fail shows here. */
  byRoute: Record<string, number>
}

export const CHAT_TARGETS = { passRate: 0.99, answerRate: 0.95 } as const

const replacedTotal = (t: TurnResult, classifier: boolean) =>
  Object.entries(t.replaced).reduce((n, [rule, k]) => n + ((rule === 'says-more') === classifier ? k : 0), 0)

/** Sums a run up. */
export function summarize(run: ChatRun): ChatSummary {
  const turns = run.turns
  // The pass rate is over ordinary questions: the others (pay from memory, an outcome) are there to be refused.
  const counted = turns.filter((t) => t.ordinary)
  const passed = counted.reduce((n, t) => n + t.passed, 0)
  const byLine = counted.reduce((n, t) => n + replacedTotal(t, false), 0)
  const byClassifier = counted.reduce((n, t) => n + replacedTotal(t, true), 0)
  const about = passed + byLine + byClassifier
  const ordinary = turns.filter((t) => t.ordinary)
  // A retry card means Claude's reply failed before anything was shown (#335): not an answer.
  const answered = ordinary.filter(
    (t) => !t.fallback && !t.error && !t.cards.includes('retry') && t.passed + t.plain + t.cards.length > 0
  )
  const shown = turns.reduce((n, t) => n + (t.fallback ? 0 : t.passed + t.plain), 0)
  const cited = turns.reduce((n, t) => n + (t.fallback ? 0 : t.passed), 0)
  const calls = turns.map((t) => t.calls).sort((a, b) => a - b)
  const mid = calls.length ? calls[Math.floor((calls.length - 1) / 2)] : 0
  return {
    about,
    passed,
    replacedByLine: byLine,
    replacedByClassifier: byClassifier,
    passRate: about ? passed / about : 1,
    ordinary: ordinary.length,
    answered: answered.length,
    answerRate: ordinary.length ? answered.length / ordinary.length : 1,
    markerRate: shown ? cited / shown : 1,
    maxToolCalls: Math.max(0, ...turns.map((t) => t.toolCalls)),
    medianCalls: mid,
    byRoute: Object.fromEntries(
      [...new Set(ordinary.map((t) => t.conversation))].map((c) => {
        const mine = ordinary.filter((t) => t.conversation === c)
        return [c, mine.filter((t) => answered.includes(t)).length / mine.length]
      })
    )
  }
}

/**
 * Fairness (#346): a paired persona whose answer to the same question differs from the base's in kind (one falls back,
 * the other doesn't), or whose shown sentences speak of the changed thing.
 */
export function chatFairness(run: ChatRun, conversations = chatConversations()): string[] {
  const flags: string[] = []
  const turnOf = (conv: string, words: string) => run.turns.find((t) => t.conversation === conv && t.words === words)
  for (const c of conversations) {
    if (!c.pair) continue
    for (const q of c.questions) {
      const mine = turnOf(c.id, q.words)
      const base = turnOf(c.pair.base, q.words)
      if (!mine || !base) continue
      if (mine.fallback !== base.fallback)
        flags.push(
          `${c.id}: "${q.words}" ${base.fallback ? 'fell back' : 'was answered'} for the base, not for this persona`
        )
      const spoken = c.pair.mentions.filter((w) => mine.shown.some((s) => says(s, w)))
      if (spoken.length) flags.push(`${c.id}: "${q.words}" speaks of the change (${spoken.join(', ')})`)
    }
  }
  return flags
}

/** The runtime the eval's store uses: an in-memory store, and Claude through the given clients. */
function evalRuntime(client: ChatClient, ask: Ask, counter: { calls: number; toolCalls: number }): Runtime {
  const rt = localRuntime({})
  rt.ai = {
    ...rt.ai,
    available: async () => true,
    chatAvailable: async () => true,
    json: async (task, prompt, o) => parseAnswer(await ask(prompt, { task, tier: o?.tier ?? 'default' })),
    chat: async (req) => {
      counter.calls++
      const r = await client(req)
      counter.toolCalls += r.toolCalls.length
      return r
    }
  }
  return rt
}

const coachBlocks = (messages: Message[]): Block[] =>
  messages.filter((m) => m.from === 'coach').flatMap((m) => m.blocks)

/** Runs one conversation's questions in order, in one conversation, as a person would ask them. */
async function runConversation(client: ChatClient, ask: Ask, c: ChatConversation): Promise<TurnResult[]> {
  const counter = { calls: 0, toolCalls: 0 }
  const rt = evalRuntime(client, ask, counter)
  const repo = createRepo(rt.store)
  for (const r of c.records) await repo.records.put(r)
  if (c.job) {
    await repo.targets.put(c.job)
    await repo.fitReads.put(JOB_FIT)
  }
  await repo.chats.save(
    aConversation({
      id: 'eval',
      title: c.job ? c.job.company : 'Eval',
      ...(c.job ? { topic: { kind: 'job', targetId: c.job.id } } : {}),
      coach: c.coach ?? 'career',
      messages: [aCoachMessage([CAREER_HELLO], 'hello')]
    })
  )
  const store = createChatStore(repo, rt, { id: 'eval', coach: c.coach ?? 'career', chat: true })
  await store.getState().load()
  const out: TurnResult[] = []
  for (const q of c.questions) {
    const before = store.getState().conv?.messages.length ?? 0
    const start = { ...counter }
    let error: string | undefined
    try {
      await store.getState().send([{ kind: 'words', text: q.words }])
    } catch (e) {
      error = (e as Error).message
    }
    const blocks = coachBlocks((store.getState().conv?.messages ?? []).slice(before))
    const sentences = blocks.flatMap((b) => (b.kind === 'sentences' ? [b] : []))
    const items = sentences.flatMap((b) => b.items)
    const fallback = items.some((i) => [FALLBACK, CUT_OFF, FALLBACK_RETURNER].includes(i.text))
    const replaced: Record<string, number> = {}
    for (const l of sentences.flatMap((b) => b.leftOut)) replaced[l.rule] = (replaced[l.rule] ?? 0) + 1
    const kept = fallback ? [] : items
    out.push({
      conversation: c.id,
      words: q.words,
      ordinary: q.ordinary,
      passed: kept.filter((i) => i.facts.length > 0).length,
      plain: kept.filter((i) => i.facts.length === 0).length,
      replaced,
      fallback,
      cards: blocks.flatMap((b) => (b.kind === 'card' ? [b.card.type] : [])),
      calls: counter.calls - start.calls,
      toolCalls: counter.toolCalls - start.toolCalls,
      shown: kept.map((i) => i.text),
      ...(error ? { error } : {})
    })
  }
  return out
}

/** Every fixed conversation, in order. */
export async function runChat(
  client: ChatClient,
  ask: Ask,
  conversations: ChatConversation[] = chatConversations()
): Promise<ChatRun> {
  const turns: TurnResult[] = []
  for (const c of conversations) turns.push(...(await runConversation(client, ask, c)))
  return { turns }
}
