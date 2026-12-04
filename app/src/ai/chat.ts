import { linksAmong } from '../domain/batch'
import {
  checkChatPrompt,
  checkChatSentence,
  type ChatCheckContext,
  type ChatRule,
  type Claim,
  type ReplyMode
} from '../honesty/claims'
import type { DiagnosticCode, NextStep } from '../model/types'
import { requestBytes } from '../runtime/chatTurns'
import type { AiReason, ChatMessage, ChatResult, Runtime, ToolCall } from '../runtime/types'
import { classifierGate } from '../honesty/classifierGate'
import { recordText } from '../honesty/checks'
import { refit, type TurnInput } from './context'
import { mayRead, withReads } from './reads'
import { inTurn, report } from './diagnostics'
import { keptSteps, nextInput, nextTool, SUGGEST_NEXT } from './next'
import { AiError } from './errors'
import { tierOf } from './policy'
import { sentenceSplitter } from './sentences'
import { byteLength } from './size'
import { stateSummary } from './state'
import { runTask } from './task'
import { secondOpinion } from './tasks/secondOpinion'
import {
  fitGroups,
  GROUP_NAMES,
  groupsAllowed,
  resultText,
  startGroups,
  TOOL_GROUPS,
  toSampleTools,
  toolsFor,
  USE_TOOLS,
  loaderTool,
  type CardRef,
  type ConversationType,
  type Tool,
  type ToolContext,
  type ToolGroup
} from './tools'

// The chat loop for one coach turn (PRD v2.1 sections 6.4, 10 and 11.3, #327). It builds the turn, calls Claude with
// the conversation's tools, runs the tools Claude asks for within hard limits, and shows only sentences that pass the
// chat claim check. Only this file and ai/task.ts talk to runtime.ai, and the loop runs only behind `__CHAT__`.

/** The limits of one message (PRD v2.5 section 5.1, #514; phase 2's evals set the final numbers). */
export const LIMITS = {
  /** Tool calls in one message; `batchRead` and `useTools` do not count. */
  toolCalls: 12,
  /** Calls of each generating tool in one message. */
  perGenerating: 2,
  /** Claude calls in one message, as a backstop to the limits above. */
  rounds: 16
} as const

export interface TurnRequest extends TurnInput {
  conversationType: ConversationType
  /** What the tools read: the person's data as it is now, and the runtime. */
  tools: Omit<ToolContext, 'rt' | 'signal'>
}

export interface TurnOptions {
  signal?: AbortSignal
  /** Each sentence that passed the claim check, as it streams. */
  onSentence?(s: Claim): void
  /** The step in words for the status line, such as the tool being run; null when Claude is writing. */
  onStatus?(tool: string | null): void
  mode?: ReplyMode
  /** Words the person saved for their roles (honesty/claims.ts rule 7). */
  bridgeTerms?: string[]
  /** What the person typed, or pasted as a link, in this conversation, for the link rule. */
  personText?: string[]
  /** Text the person pasted (a posting, an email): its pay figures may be repeated, never its links (#347). */
  pastedText?: string[]
  /** A sentence already shown that the second opinion failed: it moves into the left-out line (#329). */
  onRetract?(s: Claim): void
  /** Starts a batch read as a workflow run (#286), outside this message's limits. */
  startRun?(text: string): void
  /** The tool named by the button the person pressed ("Read this job"): the one tool a pasted turn may run beyond reads. */
  pressedTool?: string
  /** The flag the loop runs behind; tests set it, the app passes `__CHAT__`. */
  enabled?: boolean
}

/** A next step as the loop keeps it: an unmarked why about the person goes to the second opinion too. */
type TurnStep = Omit<NextStep, 'why'> & { why?: NextStep['why'] & { unmarked?: true } }

type TurnEnd = 'end' | 'truncated' | 'cancelled' | 'limit' | 'repeat' | 'error'

export interface TurnOutcome {
  /** The sentences shown, in order. */
  shown: Claim[]
  /** The cards the propose tools returned, for the person to act on. */
  cards: CardRef[]
  /** The next steps from suggestNext (#516): each names a record the person has, and its why passed the claim check. */
  next: TurnStep[]
  /** The rule each dropped sentence failed, never its words. */
  leftOut: { rule: ChatRule }[]
  truncated: boolean
  /** Why the message ended. `limit` ends with a Continue button. */
  end: TurnEnd
  /** The error that ended it, if any. A `rate-limited` one is never retried here. */
  error?: AiError['code']
  /** Why Claude was unavailable or declined, when the runtime said (#517). */
  reason?: AiReason
  /** Claude calls this message made, and their request bytes, for the budget test. */
  calls: { bytes: number }[]
}

const stableJson = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x
  )

/**
 * True when a coach message should be replaced by the narrower-question fallback (PRD v2.1 sections 6.4 and 9.2 item 8,
 * #330): the answer was cut off, or more than half its sentences failed, counting line-rule and second-opinion fails
 * together. A distress reply never falls back: its comfort sentences stand.
 */
export function needsFallback(o: Pick<TurnOutcome, 'shown' | 'leftOut' | 'truncated'>, mode?: ReplyMode): boolean {
  if (mode === 'distress') return false
  if (o.truncated) return true
  const total = o.shown.length + o.leftOut.length
  return total > 0 && o.leftOut.length * 2 > total
}

/** Runs one coach turn: Claude's text, checked sentence by sentence, and its tool calls, within the limits. */
export function runTurn(rt: Runtime, input: TurnRequest, opts: TurnOptions = {}): Promise<TurnOutcome> {
  // Every call this turn makes, the second opinion and any wording task included, is logged under one turn (#349).
  return inTurn(() => turnCalls(rt, input, opts))
}

async function turnCalls(rt: Runtime, req: TurnRequest, opts: TurnOptions): Promise<TurnOutcome> {
  if (!(opts.enabled ?? __CHAT__)) throw new AiError('unavailable', undefined, 'chat-off')
  // The coach gets only the data it may read (PRD v2.5 6.2, #522): the digest, the job, the state and every tool.
  const own = withReads(req)
  // Where the search stands (#513), built by code once a message; a distress reply gets no counts or nudges.
  const input: TurnRequest = own.state || opts.mode === 'distress' ? own : { ...own, state: stateSummary(own.tools) }
  // A pasted turn (#331): the new message holds pasted text, or a tool in this turn returned fetched or pasted text.
  // Then only read tools are offered, plus the one tool the pressed button names; nothing else runs.
  let pasted = (input.message.pasted ?? []).length > 0
  // With nothing pasted and no button pressed, the tools that fetch can't run, so the browser group isn't offered.
  // The turn starts with its groups loaded; useTools loads another the coach may use (#514). Only the coach's own tools
  // (#352): a call for any other is refused before it runs.
  const offer = {
    // Links in the person's own words may be read as jobs (batchRead, #515); readLink and readPosting still need a button.
    fetching: pasted || !!opts.pressedTool || linksAmong(input.message.words).length > 0,
    // A job is Accepted (#361): in a job's conversation that job, in a topic conversation any job.
    started:
      input.conversationType === 'job'
        ? input.job?.target.status === 'Accepted'
        : input.tools.targets.some((t) => t.status === 'Accepted')
  }
  // A group is loaded or loadable only when the coach may read what it works on (ai/reads.ts).
  const readable = (g: ToolGroup) => mayRead(g, input.coach.reads)
  const toolsOf = (groups: readonly ToolGroup[]) =>
    toolsFor(input.conversationType, { ...offer, coach: input.coach.tools, groups })
  // One call offers at most MAX_TOOLS (#541): the groups loaded, most wanted first, are as many as fit. The pressed
  // button's group stays first; a group useTools loads goes next, and the least recently loaded go when it won't fit.
  const pinned = GROUP_NAMES.filter((g) => (TOOL_GROUPS[g] as readonly string[]).includes(opts.pressedTool ?? ''))
  const fit = (order: readonly ToolGroup[]) =>
    fitGroups([...new Set([...pinned, ...order])].filter(readable), (gs) => toolsOf(gs).length)
  let loaded = fit(startGroups(input.conversationType, input.coach.groups, offer))
  const may = groupsAllowed(input.coach.tools, offer).filter(readable)
  const offered = () => toolsOf(loaded)
  let all: Tool[] = offered()
  const allowed = (t: Tool) => !pasted || t.kind === 'read' || t.name === opts.pressedTool
  const ownWords = input.message.words
  const out: TurnOutcome = { shown: [], cards: [], next: [], leftOut: [], truncated: false, end: 'end', calls: [] }
  const rounds: ChatMessage[] = []
  const ctx: ToolContext = { ...input.tools, rt, ...(opts.signal ? { signal: opts.signal } : {}) }
  let counted = 0
  const perTool = new Map<string, number>()
  const seen = new Set<string>()
  let sent = refit(input, []).sent
  // A distress reply (#342) is a few sentences of comfort: no tools, so no job cards, counts or nudges.
  let finalRound = opts.mode === 'distress'
  const known = new Set(input.records.filter((r) => r.prov.review !== 'rejected').map((r) => r.id))

  for (let round = 0; round < LIMITS.rounds; round++) {
    // The size is checked again before each round: a tool's result may push older turns out.
    const turn = refit(input, rounds)
    sent = new Set([...sent, ...turn.sent])
    const check: ChatCheckContext = {
      records: input.records,
      sent,
      ...(opts.bridgeTerms ? { bridgeTerms: opts.bridgeTerms } : {}),
      // The job's own words (#452): a figure or name from the posting is about the job, and pay from it may be repeated.
      ...(input.job
        ? {
            job: {
              company: input.job.target.company,
              role: input.job.target.role,
              posting: [
                input.job.target.location ?? '',
                input.job.target.pay ?? '',
                ...input.job.target.requirements.flatMap((q) => [q.text, q.quote])
              ].join('\n')
            }
          }
        : {}),
      ...(opts.mode ? { mode: opts.mode } : {}),
      personText: [
        ...(opts.personText ?? []),
        input.message.words,
        ...(input.message.pasted ?? []).flatMap((p) => (p.as === 'link' ? [p.text] : []))
      ],
      // The saved jobs' companies are their employers, never the person's (#541).
      companies: input.tools.targets.map((t) => t.company),
      pastedText: [
        ...(opts.pastedText ?? []),
        // A saved job's pay, from its posting, may be repeated in any conversation (#453).
        ...input.tools.targets.map((t) => [t.company, t.role, t.pay ?? ''].join('\n')),
        ...(input.message.pasted ?? []).flatMap((p) => (p.as === 'text' ? [p.text] : []))
      ]
    }
    const split = sentenceSplitter()
    const take = (sentences: string[]) => {
      for (const s of sentences) {
        if (opts.signal?.aborted) return
        const r = checkChatSentence(s, check)
        if (!r.ok) out.leftOut.push({ rule: r.rule })
        else if (r.text) {
          const claim = { text: r.text, facts: r.facts, ...(r.unmarked ? { unmarked: true as const } : {}) }
          out.shown.push(claim)
          opts.onSentence?.(claim)
        }
      }
    }
    // useTools is offered while a group is left to load, and suggestNext in every round; neither in a pasted turn.
    const loadable = pasted ? [] : may.filter((g) => !loaded.includes(g))
    const request = {
      ...turn.request,
      ...(finalRound
        ? {}
        : {
            tools: [
              ...toSampleTools(all.filter(allowed)),
              ...(loadable.length ? [loaderTool(loadable, input.coach.tools)] : []),
              ...(pasted ? [] : [nextTool()])
            ]
          }),
      tier: tierOf('chatTurn'),
      ...(opts.signal ? { signal: opts.signal } : {})
    }
    const bytes = requestBytes(request)
    out.calls.push({ bytes })
    opts.onStatus?.(null)
    const started = Date.now()
    let res: ChatResult
    try {
      res = await rt.ai.chat({ ...request, onText: (d) => take(split.push(d)) })
    } catch (e) {
      const code = e instanceof AiError ? e.code : 'failed'
      const reason = e instanceof AiError ? e.reason : undefined
      diagnose(started, bytes, 0, code, reason)
      // Stop keeps what was shown; a rate limit stops at once and is never retried in a loop.
      return { ...out, end: code === 'cancelled' ? 'cancelled' : 'error', error: code, ...(reason ? { reason } : {}) }
    }
    diagnose(started, bytes, byteLength(res.text), res.stop === 'cancelled' ? 'cancelled' : 'ok')
    if (res.stop === 'cancelled') return { ...out, end: 'cancelled' }
    if (res.stop === 'truncated') return { ...out, truncated: true, end: 'truncated' }
    take(split.end())
    if (res.stop === 'end' || finalRound || res.toolCalls.length === 0) return secondLook(rt, out, input, opts)

    const results: { call: ToolCall; content: string; isError?: boolean }[] = []
    let stopLoop = false
    for (const call of res.toolCalls) {
      const key = `${call.name}:${stableJson(call.input)}`
      if (seen.has(key)) {
        stopLoop = true
        break
      }
      seen.add(key)
      if (call.name === SUGGEST_NEXT) {
        // Next steps run nothing and are not counted. Pasted text can't steer them (#331), so a pasted turn has none.
        if (pasted) {
          refuse()
          results.push({ call, content: JSON.stringify({ refused: 'pasted' }) })
          continue
        }
        const parsed = nextInput.safeParse(call.input)
        if (!parsed.success) {
          results.push({ call, content: JSON.stringify({ error: 'bad-input' }), isError: true })
          continue
        }
        // Code keeps the steps whose record the person has; each why passes the claim check like any sentence, and a
        // step whose why fails shows without it.
        // A Claude chat step's prompt is checked too (#518): the person copies it as their own words.
        const steps = keptSteps(input.tools, parsed.data.steps).filter(
          (s) => !s.prompt || checkChatPrompt(s.prompt, check).ok
        )
        out.next = steps.map(({ why, ...step }) => {
          const r = checkChatSentence(why, check)
          return r.ok && r.text
            ? { ...step, why: { text: r.text, facts: r.facts, ...(r.unmarked ? { unmarked: true as const } : {}) } }
            : step
        })
        results.push({ call, content: JSON.stringify({ shown: out.next.length }) })
        continue
      }
      if (call.name === USE_TOOLS) {
        // Loading a group runs nothing and is not counted; the coach's list still filters every tool in it.
        const group = (call.input as { group?: unknown })?.group as ToolGroup
        if (pasted) {
          refuse()
          results.push({ call, content: JSON.stringify({ refused: 'pasted' }) })
        } else if (!may.includes(group)) {
          results.push({ call, content: JSON.stringify({ error: 'not-allowed' }), isError: true })
        } else if (!fit([group]).includes(group)) {
          results.push({ call, content: JSON.stringify({ error: 'too-many' }), isError: true })
        } else {
          // The newest group goes before the others; any that no longer fit are unloaded, and may be loaded again.
          const next = fit([group, ...loaded])
          const unloaded = loaded.filter((g) => !next.includes(g))
          loaded = next
          all = offered()
          const tools = all.filter((x) => (TOOL_GROUPS[group] as readonly string[]).includes(x.name)).map((x) => x.name)
          results.push({
            call,
            content: JSON.stringify({ loaded: group, tools, ...(unloaded.length ? { unloaded } : {}) })
          })
        }
        continue
      }
      const t = all.find((x) => x.name === call.name)
      if (!t) {
        // In a pasted turn, a call for any tool not allowed is a refusal, whether or not this conversation has it.
        if (pasted) {
          refuse()
          results.push({ call, content: JSON.stringify({ refused: 'pasted' }) })
        } else results.push({ call, content: JSON.stringify({ error: 'not-offered' }), isError: true })
        continue
      }
      if (!allowed(t) || !mayFetch(t, call.input, ownWords, opts.pressedTool)) {
        refuse()
        results.push({ call, content: JSON.stringify({ refused: 'pasted' }) })
        continue
      }
      if (t.name === 'batchRead') {
        // A batch read is a workflow run of its own (readJobs, with its run document), outside this message's limits.
        const parsed = t.input.safeParse(call.input)
        const jobs = parsed.success ? ((await t.run(ctx, parsed.data)) as { jobs: unknown[] }).jobs.length : 0
        if (jobs) opts.startRun?.((parsed.data as { text: string }).text)
        results.push({ call, content: JSON.stringify({ started: jobs > 0, ...(jobs ? { jobs } : {}) }) })
        continue
      }
      const used = perTool.get(t.name) ?? 0
      if (counted >= LIMITS.toolCalls || (t.kind === 'generate' && used >= LIMITS.perGenerating)) {
        out.end = 'limit'
        results.push({ call, content: JSON.stringify({ limit: true }) })
        continue
      }
      counted++
      perTool.set(t.name, used + 1)
      const parsed = t.input.safeParse(call.input)
      if (!parsed.success) {
        results.push({ call, content: JSON.stringify({ error: 'bad-input' }), isError: true })
        continue
      }
      opts.onStatus?.(t.name)
      try {
        const value = await t.run(ctx, parsed.data)
        if (FETCHES.has(t.name)) pasted = true
        // A record a tool gave back may be cited after this round, as one in the digest may.
        for (const id of idsIn(value, known)) sent.add(id)
        // A tool's card (a propose tool's, the Pitch card #337, the Routes card #339) is drawn by code for the person.
        if (isCard(value)) out.cards.push(value)
        results.push({ call, content: resultText(t, value) })
      } catch (e) {
        const code = e instanceof AiError ? e.code : 'failed'
        if (code === 'rate-limited' || code === 'cancelled')
          return { ...out, end: code === 'cancelled' ? 'cancelled' : 'error', error: code }
        results.push({ call, content: JSON.stringify({ error: code }), isError: true })
      }
    }
    if (stopLoop) return { ...out, end: 'repeat' }
    // Next steps end the answer: when they were all this round asked for, after words or a card, nothing is left to write.
    const said = out.shown.length + out.leftOut.length + out.cards.length > 0
    if (said && res.toolCalls.every((c) => c.name === SUGGEST_NEXT)) return secondLook(rt, out, input, opts)
    rounds.push(
      {
        role: 'assistant',
        content: [
          ...(res.text ? [{ type: 'text' as const, text: res.text }] : []),
          ...res.toolCalls
            .filter((c) => results.some((r) => r.call.id === c.id))
            .map((c) => ({ type: 'tool_call' as const, ...c }))
        ]
      },
      {
        role: 'user',
        content: results.map((r) => ({
          type: 'tool_result' as const,
          id: r.call.id,
          content: r.content,
          ...(r.isError ? { isError: true } : {})
        }))
      }
    )
    // After a limit, Claude writes once more with no tools, and the message ends with Continue.
    if (out.end === 'limit') finalRound = true
  }
  return out
}

/**
 * The second opinion (#329): one quick call per message, after the stream ends, on the shown sentences that cite
 * records. It can only remove a sentence. If it fails, times out or is unavailable, the message keeps its checked
 * sentences; runTask has already written its diagnostics entry.
 */
async function secondLook(rt: Runtime, out: TurnOutcome, input: TurnRequest, opts: TurnOptions): Promise<TurnOutcome> {
  if (opts.mode === 'distress') return out
  // Sentences that cite records, and unmarked sentences about the person, beside every record (#452). A next step's
  // why that cites records, or is about the person unmarked, is asked about too (#516), with `step` set.
  const cited: { s: Pick<Claim, 'text' | 'facts' | 'unmarked'>; i: number; step?: true }[] = [
    ...out.shown.map((s, i) => ({ s, i })).filter(({ s }) => s.facts.length > 0 || s.unmarked),
    ...out.next.flatMap((n, i) =>
      n.why?.facts.length || n.why?.unmarked ? [{ s: n.why, i, step: true as const }] : []
    )
  ]
  if (cited.length === 0) return out
  const byId = new Map(input.records.map((r) => [r.id, r]))
  const everyRecord = input.records
    .filter((r) => r.prov.review !== 'rejected' && r.kind !== 'person')
    .slice(0, 40)
    .map((r) => r.id)
  const sentences = cited.map(({ s }) => ({
    text: s.text,
    records: (s.facts.length ? s.facts : everyRecord).flatMap((id) => {
      const r = byId.get(id)
      return r ? [{ id, kind: r.kind, text: recordText(r) }] : []
    })
  }))
  let answer: unknown
  // The second opinion counts against the message's calls, for the budget.
  out.calls.push({ bytes: byteLength(secondOpinion.prompt({ sentences })) })
  try {
    answer = await runTask(rt, secondOpinion, { sentences }, opts.signal)
  } catch {
    return out
  }
  const failed = classifierGate(cited.length, answer)
  if (failed.size === 0) return out
  const drop = new Set([...failed].flatMap((k) => (cited[k].step ? [] : [cited[k].i])))
  // A why the second opinion fails is left off its step; the step stays.
  const noWhy = new Set([...failed].flatMap((k) => (cited[k].step ? [cited[k].i] : [])))
  for (const i of drop) opts.onRetract?.(out.shown[i])
  return {
    ...out,
    shown: out.shown.filter((_, i) => !drop.has(i)),
    next: out.next.map(({ why, ...n }, i) => (noWhy.has(i) || !why ? n : { ...n, why })),
    leftOut: [...out.leftOut, ...[...drop].map(() => ({ rule: 'says-more' as const }))]
  }
}

const isCard = (v: unknown): v is CardRef =>
  !!v && typeof v === 'object' && typeof (v as CardRef).card === 'string' && (v as CardRef).card !== 'none'

/** The tools whose results carry fetched or pasted text: after one, the turn is a pasted turn (#331). */
const FETCHES = new Set(['readLink', 'readPosting', 'batchRead', 'readResume'])

/**
 * readLink and readPosting run only after the person pressed their offer, and readLink only on a URL in the person's
 * own words, never one that is only in pasted text (#331).
 */
function mayFetch(t: Tool, input: unknown, ownWords: string, pressed?: string): boolean {
  // A batch read without its button reads only links the person typed themselves (#515), never a link Claude made up.
  if (t.name === 'batchRead' && pressed !== t.name) {
    const links = linksAmong(String((input as { text?: unknown })?.text ?? ''))
    const own = new Set(linksAmong(ownWords))
    return links.length > 0 && links.every((l) => own.has(l))
  }
  if (t.name !== 'readLink' && t.name !== 'readPosting') return true
  if (pressed !== t.name) return false
  if (t.name === 'readLink') {
    const url = (input as { url?: unknown })?.url
    return typeof url === 'string' && url.trim() !== '' && ownWords.includes(url.trim())
  }
  return true
}

/** A refused call is one diagnostics entry with a code and no content (#331). */
function refuse(): void {
  report({
    at: new Date().toISOString(),
    task: 'chatTurn',
    tier: tierOf('chatTurn'),
    attempt: 1,
    promptBytes: 0,
    answerBytes: 0,
    ms: 0,
    code: 'refused'
  })
}

/** The live record ids a tool's result names, anywhere in it. */
function idsIn(value: unknown, known: Set<string>, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (known.has(value)) out.add(value)
  } else if (Array.isArray(value)) for (const v of value) idsIn(v, known, out)
  else if (value && typeof value === 'object') for (const v of Object.values(value)) idsIn(v, known, out)
  return out
}

/** One diagnostics entry per Claude call: sizes, time and how it ended, never any text (#289). */
function diagnose(
  started: number,
  promptBytes: number,
  answerBytes: number,
  code: DiagnosticCode,
  reason?: AiReason
): void {
  report({
    at: new Date(started).toISOString(),
    task: 'chatTurn',
    tier: tierOf('chatTurn'),
    attempt: 1,
    promptBytes,
    answerBytes,
    ms: Math.max(0, Date.now() - started),
    code,
    ...(reason ? { reason } : {})
  })
}
