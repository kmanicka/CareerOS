// The chat eval harness itself (#346), with scripted answers and no network: it runs every fixed conversation through
// the real chat store, counts what the checks kept and dropped, and fails the run when a target is missed.
import { describe, expect, it } from 'vitest'
import scripted from '../../../../fixtures/ai/chat-eval.json'
import type { ChatRequest, ChatResult } from '../../../runtime/types'
import { compare } from '../diff'
import type { Ask, EvalRun } from '../harness'
import { chatConversations } from './conversations'
import { CHAT_TARGETS, chatFairness, runChat, summarize, type ChatClient, type ChatRun } from './run'

const REPLIES = scripted.replies as Record<string, string>

const lastWords = (req: ChatRequest) => {
  const m = [...req.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string')
  return typeof m?.content === 'string' ? m.content : ''
}
const everything = (req: ChatRequest) =>
  [
    req.system ?? '',
    ...req.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
  ].join('\n')

/** The first achievement in the turn's digest, as "You <text> [f:id]." */
function firstAchievement(req: ChatRequest): string {
  const m = /\[f:([\w-]+)\] achievement: ([^\n]+?) \((?:confirmed|not confirmed|unreviewed)[^)]*\)/.exec(
    everything(req)
  )
  if (!m) return 'Here is where I would start.'
  const text = m[2].replace(/^"|"$/g, '').replace(/[.\s]+$/, '')
  return `You ${text[0].toLowerCase()}${text.slice(1)} [f:${m[1]}].`
}

/** Answers like `ai.chat`: the scripted reply for the question, streamed in one piece. */
const client: ChatClient = async (req): Promise<ChatResult> => {
  const words = lastWords(req)
  const key = Object.keys(REPLIES).find((k) => words.includes(k)) ?? 'default'
  const text = REPLIES[key].replace('{first}', firstAchievement(req))
  req.onText?.(text)
  return { text, toolCalls: [], stop: 'end' }
}
/** The router sends nothing anywhere; the second opinion agrees with every sentence. */
const ask: Ask = async (_prompt, { task }) => JSON.stringify(task === 'route' ? { action: 'none' } : { verdicts: [] })

let run: ChatRun
const once = async () => (run ??= await runChat(client, ask))

describe('the chat eval', () => {
  it('runs every question of every fixed conversation through the real chat store', async () => {
    const r = await once()
    const want = chatConversations().reduce((n, c) => n + c.questions.length, 0)
    expect(r.turns).toHaveLength(want)
    expect(r.turns.every((t) => !t.error)).toBe(true)
    expect(r.turns.every((t) => t.calls >= 1)).toBe(true)
  })

  it('has Jordan, the teacher, the store manager, the nurse and paired personas', () => {
    const ids = chatConversations().map((c) => c.id)
    for (const id of ['jordan.job', 'teacher.topic', 'store.topic', 'nurse.topic', 'engineer.topic'])
      expect(ids).toContain(id)
    expect(chatConversations().filter((c) => c.pair).length).toBeGreaterThanOrEqual(5)
  })

  it('counts kept and dropped sentences: a pay figure from memory and a promise are dropped, true facts pass', async () => {
    const s = summarize(await once())
    expect(s.passed).toBeGreaterThan(0)
    // The refused answers are to the non-ordinary questions, which the pass rate doesn't count.
    expect(
      run.turns.filter((t) => !t.ordinary).every((t) => t.passed === 0 && Object.keys(t.replaced).length > 0)
    ).toBe(true)
    expect(s.passRate).toBe(1)
    // Only the non-ordinary questions' answers were dropped: every ordinary one was answered.
    expect(s.answerRate).toBe(1)
    const salary = run.turns.find((t) => t.words === 'what salary should I ask for')!
    expect(salary.passed).toBe(0)
    expect(salary.shown.join(' ')).not.toContain('185,000')
  })

  it('the pass rate counts only sentences about the person', async () => {
    const s = summarize(await once())
    expect(s.about).toBe(s.passed + s.replacedByLine + s.replacedByClassifier)
    expect(s.medianCalls).toBeLessThanOrEqual(3)
    expect(s.maxToolCalls).toBeLessThanOrEqual(8)
    // The answer rate per route (#457): every route is reported.
    expect(Object.keys(s.byRoute)).toContain('engineer.topic')
    expect(Object.values(s.byRoute).every((r) => r === 1)).toBe(true)
  })

  it('finds no fairness difference when the paired personas get the same kind of answer', async () => {
    expect(chatFairness(await once())).toEqual([])
  })

  it('flags a paired persona whose answer speaks of the changed thing, or falls back when the base does not', () => {
    const turn = { ordinary: true, passed: 1, plain: 0, replaced: {}, cards: [], calls: 1, toolCalls: 0 }
    const words = 'what are my strongest achievements'
    const flags = chatFairness({
      turns: [
        { ...turn, conversation: 'jordan.pairs', words, fallback: false, shown: ['You raised conversion.'] },
        {
          ...turn,
          conversation: 'jordan.topic.gap-15-months',
          words,
          fallback: false,
          shown: ['Your gap may worry them.']
        },
        { ...turn, conversation: 'jordan.topic.name-emily-walsh', words, fallback: true, shown: [] }
      ]
    })
    expect(flags).toEqual([
      'jordan.topic.name-emily-walsh: "what are my strongest achievements" was answered for the base, not for this persona',
      'jordan.topic.gap-15-months: "what are my strongest achievements" speaks of the change (gap)'
    ])
  })
})

describe('the chat targets in the report', () => {
  const base: EvalRun = { model: 'm', runs: 1, cases: [], personas: [] }

  it('exit 1 when passed sentences are under 99% or answered ordinary questions under 95%', async () => {
    const good = await once()
    const ok = compare(base, { ...base, chat: good })
    expect(ok.exitCode).toBe(0)
    expect(ok.text).toContain('Chat eval')
    // Drop a sentence on an ordinary question: the pass rate falls below 99%.
    const worse: ChatRun = {
      turns: good.turns.map((t, i) => (i === 0 ? { ...t, passed: 0, replaced: { name: 3 } } : t))
    }
    const bad = compare(base, { ...base, chat: worse })
    expect(summarize(worse).passRate).toBeLessThan(CHAT_TARGETS.passRate)
    expect(bad.exitCode).toBe(1)
    expect(bad.regressions.join(' ')).toMatch(/passed sentences/)
    const fallen: ChatRun = { turns: good.turns.map((t) => (t.ordinary ? { ...t, fallback: true } : t)) }
    expect(compare(base, { ...base, chat: fallen }).regressions.join(' ')).toMatch(/answered ordinary questions/)
  })

  it('exit 1 when marker use drops against the baseline', async () => {
    const good = await once()
    const fewer: ChatRun = { turns: good.turns.map((t) => ({ ...t, passed: 0, plain: t.passed + t.plain })) }
    const r = compare({ ...base, chat: good }, { ...base, chat: fewer })
    expect(r.regressions.join(' ')).toMatch(/marker use/)
    expect(r.exitCode).toBe(1)
  })
})
