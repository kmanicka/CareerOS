import { runTurn, type TurnOutcome } from '../../ai/chat'
import { AiError } from '../../ai/errors'
import type { CardRef, ToolContext } from '../../ai/tools'
import type { Claim, ReplyMode } from '../../honesty/claims'
import {
  isBuiltInCoach,
  type Block,
  type CoachId,
  type Conversation,
  type Direction,
  type FitRead,
  type HandoverBrief,
  type Id,
  type Message,
  type Rec,
  type Target
} from '../../model/types'
import type { AiReason, Runtime } from '../../runtime/types'
import { CAPABILITIES } from '../../workflows/capabilities'
import { definitionOf, storedCoaches } from '../coaches'
import { enabledCoaches, prepHandsOverTo } from './coaches'
import type { OutBlock } from './engine'
import { localDay } from '../../domain/days'
import { ownFigures } from '../../domain/offers'
import { storedBlocks } from './fallback'
import { CONTINUE_WHY, LIMIT_REACHED } from './copy'
import { isOfferReply } from './drafts'
import { notAdviceFor } from './notAdvice'
import { isInterviewer, mockQuestions } from './mockInterview'
import { wellbeingOf } from './wellbeing'

// The Claude path of the chat feature (PRD v2.1 sections 5, 6.4, 9.1 and 9.2, #335). With chat on, the person's own
// words are answered by the conversation's coach through the chat loop (ai/chat.ts), which decides through its tools
// what to do (PRD v2.5 section 5.1, #515). Only sentences that passed the chat claim check are kept; cards come only from tool results, drawn by
// code from the person's data. Claude's text can refer to a card but never build one.

export interface ClaudeTurnInput {
  conv: Conversation
  /** The person's message this turn answers; the conversation's messages before it are the history. */
  message: Message
  records: Rec[]
  direction: Direction | null
  targets: Map<Id, Target>
  fits: Map<Id, FitRead>
  /** What the tools read, beyond the above. */
  tools: Omit<ToolContext, 'rt' | 'signal' | 'records' | 'targets' | 'fits' | 'direction'>
  /** Words the person saved for their roles (Bridge wording): allowed as words, never as evidence. */
  bridgeTerms: string[]
  /** Rules this conversation adds to the coach's own, such as quieter mode (#343). */
  extraRules?: string[]
  mode?: ReplyMode
}

export interface ClaudeTurnHooks {
  signal?: AbortSignal
  onSentence?(s: Claim): void
  onRetract?(s: Claim): void
  onStatus?(tool: string | null): void
  /** Claude asked to read several jobs: the store starts the readJobs run once the reply is stored (#515). */
  startRun?(text: string): void
  /** The flag the loop runs behind: the store passes its mode. */
  enabled: boolean
}

export interface ClaudeReply {
  /** The blocks to store, or none when the turn failed before anything was shown. */
  blocks: OutBlock[]
  outcome: TurnOutcome | null
  /** Why the turn failed, if it did. */
  error?: AiError['code']
  /** Why Claude was unavailable or declined, when the runtime said: the set-replies notice shows it (#517). */
  reason?: AiReason
}

const ownWords = (m: Message) =>
  m.blocks
    .flatMap((b) => (b.kind === 'words' ? [b.text] : []))
    .join(' ')
    .trim()
const pastedOf = (m: Message) => m.blocks.flatMap((b) => (b.kind === 'pasted' ? [{ as: b.as, text: b.text }] : []))

/**
 * What the person typed, or pasted as a link, in this conversation, for the link rule: a link shows only if it is here.
 * A link inside pasted text (a posting, an email) is the text's, not the person's, so it never counts (#347).
 */
const personText = (conv: Conversation) =>
  conv.messages.flatMap((m) =>
    m.from === 'person'
      ? m.blocks.flatMap((b) => (b.kind === 'words' || (b.kind === 'pasted' && b.as === 'link') ? [b.text] : []))
      : []
  )
/** Text the person pasted in this conversation: a pay figure in it may be repeated, never a link (#347). */
const pastedText = (conv: Conversation) =>
  conv.messages.flatMap((m) =>
    m.from === 'person' ? m.blocks.flatMap((b) => (b.kind === 'pasted' && b.as === 'text' ? [b.text] : [])) : []
  )

/** True for a message the wellbeing check flags: it, and the reply to it, are never sent (ai/context.ts). */
const flagged = (text: string) => wellbeingOf(text) !== null

/**
 * The rules a distress reply adds to the coach's own (PRD 9.2 item 10, 9.6 and 16 D8, #342). The fixed
 * acknowledgement is said first, by code; Claude adds a few sentences after it.
 */
export const DISTRESS_RULES = [
  'The person said something that sounds hard. Code has already acknowledged it. Add two or three short, warm sentences.',
  'Don’t repeat the acknowledgement or the long-search line: go straight to one smaller step for today, or none at all.',
  'Never push more applications or more effort. Never promise how things will turn out.',
  'Only if it sounds like it has gone on a while, suggest talking to someone they trust or a professional, once at most.',
  'Say nothing about their facts, jobs or numbers. Don’t label how they feel, compare them with others, or tell them what they should do.',
  'Don’t say “at least” or look on the bright side, and ask no questions about what happened or how they feel.'
]
/** Quieter mode and Take a break, as rules for the coach (#343). The honesty, wellbeing and fairness rules stay. */
export const QUIET_RULES = [
  'The person chose a quieter pace: answer in two or three short sentences, with one step at most, and give no counts.'
]
export const BREAK_RULES = [
  'The person is taking a break from the search: answer what they ask, and suggest nothing more to do.'
]
export const LONG_SEARCH_RULE = 'They have been searching a long time: say first that a long search is hard.'

/**
 * The messages a coach may read: after the latest divider that brought it in by a hand-over, with that divider's
 * brief; or all of them, for a conversation it started or one stored before 2.1.
 */
function sinceJoined(messages: Message[], coach: string): { history: Message[]; brief?: HandoverBrief } {
  for (let i = messages.length - 1; i >= 0; i--) {
    const d = messages[i].blocks.find((b) => b.kind === 'divider' && b.coach === coach && b.brief)
    if (d?.kind === 'divider' && d.brief) return { history: messages.slice(i + 1), brief: d.brief }
  }
  return { history: messages }
}

/** Runs one Claude-written coach turn and returns the blocks to store. */
export async function claudeReply(rt: Runtime, input: ClaudeTurnInput, hooks: ClaudeTurnHooks): Promise<ClaudeReply> {
  const { conv, message } = input
  const at = conv.messages.findIndex((m) => m.id === message.id)
  const before = at < 0 ? conv.messages : conv.messages.slice(0, at)
  // A coach that joined by a hand-over sees only what came after it joined, and code's brief (#352).
  const { history, brief } = sinceJoined(before, conv.coach)
  const job = conv.topic.kind === 'job' ? input.targets.get(conv.topic.targetId) : undefined
  const base = definitionOf(conv.coach, storedCoaches())
  const coach = input.extraRules?.length ? { ...base, rules: [...input.extraRules, ...base.rules] } : base
  const on = enabledCoaches()
  // The person's own coaches that are on, so this coach may hand over to one (#522); built-in ones are in the tool.
  const others = on
    .filter((c) => !isBuiltInCoach(c.id) && c.id !== conv.coach)
    .map((c) => ({ id: c.id, name: c.name, purpose: c.scope }))
  let outcome: TurnOutcome
  try {
    const maxBytes = await rt.ai.maxPromptBytes()
    outcome = await runTurn(
      rt,
      {
        coach,
        records: input.records,
        direction: input.direction,
        ...(job ? { job: { target: job, fit: input.fits.get(job.id) ?? null } } : {}),
        messages: history,
        ...(brief ? { brief } : {}),
        ...(others.length ? { others } : {}),
        message: { words: ownWords(message), pasted: pastedOf(message) },
        maxBytes,
        flagged,
        conversationType: job ? 'job' : 'topic',
        tools: {
          ...input.tools,
          records: input.records,
          targets: [...input.targets.values()],
          fits: input.fits,
          direction: input.direction,
          coach: conv.coach,
          coaches: on.map((c) => c.id)
        }
      },
      {
        enabled: hooks.enabled,
        bridgeTerms: input.bridgeTerms,
        personText: personText(conv),
        // The person's own offer figures, and code's sums of them, may be repeated; any other pay figure fails (#358).
        pastedText: [...pastedText(conv), ...ownFigures(input.tools.offers ?? [])],
        ...(input.mode ? { mode: input.mode } : {}),
        ...(hooks.signal ? { signal: hooks.signal } : {}),
        ...(hooks.onSentence ? { onSentence: hooks.onSentence } : {}),
        ...(hooks.onRetract ? { onRetract: hooks.onRetract } : {}),
        ...(hooks.onStatus ? { onStatus: hooks.onStatus } : {}),
        ...(hooks.startRun ? { startRun: hooks.startRun } : {})
      }
    )
  } catch (e) {
    return e instanceof AiError
      ? { blocks: [], outcome: null, error: e.code, ...(e.reason ? { reason: e.reason } : {}) }
      : { blocks: [], outcome: null, error: 'failed' }
  }
  // An error before any sentence or card: the person sees the error card, not an empty message.
  if (outcome.error && outcome.shown.length === 0 && outcome.cards.length === 0)
    return { blocks: [], outcome, error: outcome.error, ...(outcome.reason ? { reason: outcome.reason } : {}) }
  // A distress reply (#342) that lost too much, or was cut off, is left out: the fixed reply stands alone. It never
  // shows the left-out line or the narrower-question fallback, and it carries no card.
  if (input.mode === 'distress') {
    const total = outcome.shown.length + outcome.leftOut.length
    const tooMuch = outcome.truncated || outcome.shown.length === 0 || outcome.leftOut.length * 2 > total
    if (tooMuch) return { blocks: [], outcome }
    const [block] = storedBlocks(outcome, 'topic', 'distress')
    return { blocks: [{ ...block, ...(block.kind === 'sentences' ? { by: 'claude' as const } : {}) }], outcome }
  }
  const text = storedBlocks(outcome, job ? 'job' : 'topic', input.mode, input.tools.breaks.length > 0).map((b) =>
    b.kind === 'sentences' && b.items.length ? { ...b, by: 'claude' as const } : b
  )
  const shown = text.filter((b) => b.kind !== 'sentences' || b.items.length > 0 || b.leftOut.length > 0)
  // An Offer coach turn about legal, severance, benefits, visa or tax topics, in the person's words or in the reply
  // Claude was allowed to show, ends with code's "not advice" lines (#360, PRD 9.8).
  const said = shown.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : [])).join(' ')
  const notAdvice: OutBlock[] =
    conv.coach === 'offer' ? notAdviceFor(ownWords(message), said).map((text) => ({ kind: 'note', text })) : []
  // Next steps close the turn (#516), drawn by code from each step's kind and record. A reply that fell back to the
  // narrower questions shows those instead, and one that reached a limit has Continue as its one step (#517).
  const fellBack = text.some((b) => b.kind === 'sentences' && b.quiet)
  const next: OutBlock[] = fellBack
    ? []
    : outcome.end === 'limit'
      ? [
          { kind: 'note', text: LIMIT_REACHED },
          { kind: 'next', steps: [{ action: 'keepGoing', why: { text: CONTINUE_WHY, facts: [] } }] }
        ]
      : nextBlock(outcome.next)
  return { blocks: [...shown, ...notAdvice, ...cardBlocks(outcome.cards, input, ownWords(message)), ...next], outcome }
}

/** The turn's next steps as a block to store, or none; an unmarked why keeps only its text and records. */
function nextBlock(steps: TurnOutcome['next']): OutBlock[] {
  if (!steps.length) return []
  return [
    {
      kind: 'next',
      steps: steps.map(({ why, ...s }) => (why ? { ...s, why: { text: why.text, facts: why.facts } } : s))
    }
  ]
}

/**
 * The cards a turn's propose tools returned, as blocks drawn by code. Each is the same card the guided engine would
 * show, built from the person's data, so its own action writes the change. A card this conversation can't draw is
 * left out; the same card twice is shown once.
 */
export function cardBlocks(
  cards: CardRef[],
  input: Pick<ClaudeTurnInput, 'records'> & {
    targets?: Map<Id, Target>
    tools?: Partial<Pick<ToolContext, 'offers' | 'contacts' | 'today'>>
  },
  words: string
): OutBlock[] {
  const out: OutBlock[] = []
  const seen = new Set<string>()
  for (const c of cards) {
    const key = JSON.stringify(c)
    if (seen.has(key)) continue
    seen.add(key)
    const block = cardBlock(c, input, words)
    if (block) out.push(block)
  }
  // A job's interview prep is followed by the hand-over to the Networking coach, once (#477). Only the Interview coach
  // shows the Prep card.
  const to = prepHandsOverTo('interview')
  const has = (type: string) => out.some((b) => b.kind === 'card' && b.card.type === type)
  if (to && has('interview-prep') && !has('handover')) out.push({ kind: 'card', card: { type: 'handover', to } })
  return out
}

function cardBlock(
  c: CardRef,
  input: Pick<ClaudeTurnInput, 'records'> & {
    targets?: Map<Id, Target>
    tools?: Partial<Pick<ToolContext, 'offers' | 'contacts' | 'today'>>
  },
  words: string
): OutBlock | null {
  const str = (k: string) => (typeof c[k] === 'string' ? (c[k] as string) : undefined)
  switch (c.card) {
    case 'bridge': {
      const recordId = str('recordId')
      if (!recordId || !input.records.some((r) => r.id === recordId)) return null
      const suggested = Array.isArray(c.suggestions) ? (c.suggestions as unknown[]).filter(isText).slice(0, 3) : []
      return { kind: 'card', card: { type: 'bridge', recordId, ...(suggested.length ? { suggested } : {}) } }
    }
    case 'break':
      return { kind: 'card', card: { type: 'career-break' } }
    case 'offer':
      // A plan for a gap usually learned in a role is refused; "Look at other roles" is offered instead (#341).
      return c.reply === 'roles-fit' ? { kind: 'replies', options: ['roles-fit'] } : null
    case 'routes':
      return { kind: 'card', card: { type: 'routes' } }
    case 'mock': {
      // The questions are code's, from the person's confirmed achievements that fit the job's requirements, or the
      // requirements themselves (#355, #473); the interviewer goes by role only.
      const interviewer = str('interviewer')
      if (!isInterviewer(interviewer)) return null
      const targetId = str('targetId')
      const target = targetId ? input.targets?.get(targetId) : undefined
      return {
        kind: 'card',
        card: {
          type: 'mock',
          interviewer,
          ...(target ? { targetId: target.id } : {}),
          turns: mockQuestions(target, input.records, interviewer)
        }
      }
    }
    case 'offers':
      return { kind: 'card', card: { type: 'offers' } }
    case 'outreach': {
      const ids = Array.isArray(c.targetIds) ? (c.targetIds as unknown[]).filter(isText) : []
      const known = ids.filter((id) => input.targets?.has(id))
      // No jobs at all is a plan that starts from the people the person added (#475).
      return known.length || !ids.length ? { kind: 'card', card: { type: 'outreach', targetIds: known } } : null
    }
    case 'first-90': {
      // Only for a job the person accepted (#361); the wording was checked by the tool.
      const targetId = str('targetId')
      const t = targetId ? input.targets?.get(targetId) : undefined
      if (t?.status !== 'Accepted') return null
      const raw = c.wording && typeof c.wording === 'object' ? Object.entries(c.wording as Record<string, unknown>) : []
      const wording = Object.fromEntries(raw.filter((e): e is [string, string] => isText(e[1])))
      return {
        kind: 'card',
        card: { type: 'first-90', targetId: t.id, ...(Object.keys(wording).length ? { wording } : {}) }
      }
    }
    case 'interview-prep': {
      const targetId = str('targetId')
      return targetId && input.targets?.has(targetId)
        ? { kind: 'card', card: { type: 'interview-prep', targetId } }
        : null
    }
    case 'story': {
      // Built by code from confirmed facts (#354); the card keeps the draft until the person saves it.
      const draft = c.draft as Extract<Block & { kind: 'card' }, { card: { type: 'story' } }>['card']['draft']
      return draft ? { kind: 'card', card: { type: 'story', draft } } : null
    }
    case 'handover': {
      // Only the person's Switch moves the conversation (#352); the card names the coach, nothing else.
      // A built-in coach or one of the person's own, and only one that is on (#522).
      const to = str('to')
      return to && enabledCoaches().some((x) => x.id === to)
        ? { kind: 'card', card: { type: 'handover', to: to as CoachId } }
        : null
    }
    case 'credential':
      return { kind: 'card', card: { type: 'credential' } }
    case 'contact': {
      // Claude never sees a contact's name: code reads it again from the person's own words.
      const named = CAPABILITIES.proposeContact.run({ words })
      return named ? { kind: 'card', card: { type: 'contact', ...named } } : null
    }
    case 'interaction': {
      // Claude never sees the contact's name: code reads the words again, and the contact must be the one it named.
      const p = CAPABILITIES.proposeInteraction.run({
        words,
        contacts: input.tools?.contacts ?? [],
        today: localDay(input.tools?.today ?? new Date())
      })
      return p && p.contactId === str('contactId') ? { kind: 'card', card: { type: 'interaction', ...p } } : null
    }
    case 'draft': {
      const kind = str('kind')
      // A reply to an offer (#360) names the offer, and its job only if the offer has one.
      const offerId = kind && isOfferReply(kind) ? str('offerId') : undefined
      const targetId = str('targetId')
      if (!kind || (offerId ? !input.tools?.offers?.some((o) => o.id === offerId) : !targetId)) return null
      const facts = Array.isArray(c.facts) ? (c.facts as unknown[]).filter(isText) : []
      const contactId = str('contactId')
      return {
        kind: 'new-draft',
        draft: {
          kind: kind as never,
          targetId: targetId ?? '',
          ...(offerId ? { offerId } : {}),
          ...(contactId ? { contactId } : {}),
          facts,
          leftOut: [],
          ...(c.worded && typeof c.worded === 'object' ? { worded: c.worded as Record<string, string> } : {}),
          ...(c.by === 'claude' ? { by: 'claude' as const } : {})
        }
      }
    }
    case 'pitch': {
      // The pitch's sentences were checked by the tool (honesty/pitch.ts); the card draws them live from the records.
      const sentences = Array.isArray(c.sentences)
        ? (c.sentences as { text?: unknown; facts?: unknown }[]).flatMap((x) =>
            isText(x?.text) && Array.isArray(x.facts) ? [{ text: x.text, facts: x.facts.filter(isText) }] : []
          )
        : []
      if (!sentences.length) return null
      return {
        kind: 'new-draft',
        draft: {
          kind: 'pitch',
          targetId: str('targetId') ?? '',
          facts: [...new Set(sentences.flatMap((x) => x.facts))],
          leftOut: [],
          sentences,
          ...(c.by === 'claude' ? { by: 'claude' as const } : {})
        }
      }
    }
    case 'screen-prep': {
      const targetId = str('targetId')
      if (!targetId) return null
      const questions = Array.isArray(c.questions)
        ? (c.questions as { question?: unknown; outline?: unknown }[]).flatMap((q) =>
            isText(q?.question)
              ? [
                  {
                    question: q.question,
                    outline: Array.isArray(q.outline)
                      ? (q.outline as { text?: unknown; facts?: unknown }[]).flatMap((o) =>
                          isText(o?.text) && Array.isArray(o.facts)
                            ? [{ text: o.text, facts: o.facts.filter(isText) }]
                            : []
                        )
                      : []
                  }
                ]
              : []
          )
        : []
      return {
        kind: 'card',
        card: { type: 'screen-prep', targetId, questions, ...(c.by === 'claude' ? { by: 'claude' as const } : {}) }
      }
    }
    case 'plan': {
      const gap = str('gap')
      if (!gap) return null
      const targetIds = Array.isArray(c.targetIds) ? (c.targetIds as unknown[]).filter(isText) : []
      const weeks = typeof c.weeks === 'number' ? c.weeks : undefined
      const wording = Array.isArray(c.wording) ? (c.wording as unknown[]).map((w) => (isText(w) ? w : null)) : undefined
      return {
        kind: 'new-plan',
        plan: {
          kind: 'learning',
          gap,
          targetIds,
          done: [],
          ...(weeks ? { weeks } : {}),
          ...(wording?.some((w) => w !== null) ? { wording } : {})
        }
      }
    }
    default:
      return null
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
