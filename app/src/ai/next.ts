import { z } from 'zod'
import {
  CODE_STEPS,
  MAX_NEXT_STEPS,
  MAX_PROMPT,
  NEXT_ACTION_NAMES,
  NEXT_ACTIONS,
  type NextAction
} from '../model/types'
import type { ChatTool } from '../runtime/types'
import type { ToolContext } from './tools'

// Next steps (PRD v2.5 section 5.1, #516). Claude ends a turn by calling suggestNext with 1 to 5 steps, each a fixed
// kind, the record it names and a one-sentence why. Code keeps only steps whose record the person has, the loop runs
// each why through the claim check (ai/chat.ts), and the chat feature draws the buttons in its own words. Claude never
// writes a button's label.

export const SUGGEST_NEXT = 'suggestNext'

/** The kinds Claude may pick: every kind but code's own. */
const CLAUDE_KINDS = NEXT_ACTION_NAMES.filter((k) => !CODE_STEPS.includes(k)) as [NextAction, ...NextAction[]]

/** What each kind does, for Claude. Its button's words are code's (features/chat/nextSteps.ts). */
const KINDS: Partial<Record<NextAction, string>> = {
  openJob: 'open a saved job to look at it',
  readFit: 'read how the person fits a saved job',
  talkJob: 'start a conversation about one saved job',
  prepInterview: 'prepare for an interview for a saved job',
  draftFollowUp: 'draft a follow-up about a saved job',
  confirmFact: 'open a fact that still needs the person’s OK, to confirm or reject it',
  addResume: 'add a resume',
  reviewFacts: 'review their facts on Profile',
  rolesFit: 'see which roles fit their background',
  skillMap: 'see which skills their saved jobs ask for',
  shortlist: 'pick three saved jobs to work on this week',
  myPitch: 'work on “Tell me about yourself”',
  takeBreak: 'take a break from the search for today',
  inChat:
    'do something that needs the Claude chat’s own tools, such as searching job boards or the web, in a Claude chat the person opens'
}

const TARGET: Record<'job' | 'fact' | 'none' | 'prompt', string> = {
  job: 'target: the job’s id',
  fact: 'target: the fact’s id',
  none: 'no target',
  prompt:
    'prompt: the request for that chat, starting “Use CareerOS to”, with no link and nothing about the person: the chat reads their facts from CareerOS'
}

export const nextInput = z.object({
  steps: z
    .array(
      z.object({
        action: z.enum(CLAUDE_KINDS),
        why: z.string().trim().min(1).max(200),
        target: z.string().optional(),
        prompt: z.string().trim().max(MAX_PROMPT).optional()
      })
    )
    .min(1)
    .max(MAX_NEXT_STEPS)
})
export type NextInput = z.infer<typeof nextInput>

/** suggestNext in the shape `sample` takes. */
export function nextTool(): ChatTool {
  const kinds = CLAUDE_KINDS.map((k) => `${k} (${KINDS[k]}; ${TARGET[NEXT_ACTIONS[k]]})`).join('; ')
  const { $schema: _drop, ...schema } = z.toJSONSchema(nextInput, { io: 'input' }) as Record<string, unknown>
  void _drop
  return {
    name: SUGGEST_NEXT,
    description:
      `Call this last, once, to end your answer with 1 to ${MAX_NEXT_STEPS} next steps the person can take now, best first. ` +
      'Each step is a kind, the id of the record it names, and why: one short sentence that follows the honesty rule. ' +
      'CareerOS writes each button; don’t list the steps in your words. A step that names a record the person doesn’t have is dropped. ' +
      `Kinds: ${kinds}.`,
    inputSchema: { type: 'object', ...schema }
  }
}

/**
 * The steps whose record the person has: a saved job for a job's step, and for confirmFact a fact still waiting for
 * their OK. A step that names a missing record is dropped, the same kind and record twice is kept once, and a step
 * with no record of its kind drops any id Claude gave it. A Claude chat step keeps its prompt, and is dropped without
 * one or with a link or an email address in it (#517).
 */
export function keptSteps(
  ctx: Pick<ToolContext, 'targets' | 'records'>,
  steps: NextInput['steps']
): { action: NextAction; target?: string; why: string; prompt?: string }[] {
  const out: { action: NextAction; target?: string; why: string; prompt?: string }[] = []
  const seen = new Set<string>()
  for (const s of steps) {
    const kind = NEXT_ACTIONS[s.action]
    const target = s.target?.trim()
    if (kind === 'job' && !ctx.targets.some((t) => t.id === target)) continue
    if (kind === 'fact') {
      const r = ctx.records.find((x) => x.id === target)
      if (!r || r.kind === 'person' || r.prov.review === 'rejected' || r.prov.review === 'confirmed') continue
    }
    const prompt = s.prompt?.trim()
    if (kind === 'prompt' && (!prompt || /https?:|www\.|\S@\S/i.test(prompt))) continue
    const key = `${s.action}:${kind === 'job' || kind === 'fact' ? target : ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      action: s.action,
      ...((kind === 'job' || kind === 'fact') && target ? { target } : {}),
      why: s.why.trim(),
      ...(kind === 'prompt' ? { prompt } : {})
    })
  }
  return out.slice(0, MAX_NEXT_STEPS)
}
