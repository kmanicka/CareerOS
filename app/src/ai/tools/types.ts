import type { z } from 'zod'
import type {
  CareerBreak,
  Contact,
  Direction,
  Draft,
  EligibilityAnswer,
  FitRead,
  Id,
  Interaction,
  LearningPath,
  NetworkEvent,
  Offer,
  Plan,
  Rec,
  ResumeDoc,
  Source,
  Story,
  Target
} from '../../model/types'
import type { Runtime } from '../../runtime/types'

/**
 * read: looks at the person's data. generate: asks Claude through a checked task. propose: returns a card for the
 * person to OK; the card's action writes it, never the tool. code: a queue run by code, outside the turn's limits.
 */
type ToolKind = 'read' | 'generate' | 'propose' | 'code'

/** What a tool may read: the person's data as it is now, the runtime for a generating tool, and Stop. */
export interface ToolContext {
  records: Rec[]
  sources: Source[]
  targets: Target[]
  fits: Map<Id, FitRead>
  answers: EligibilityAnswer[]
  direction: Direction | null
  contacts: Contact[]
  breaks: CareerBreak[]
  resumes: ResumeDoc[]
  plans: Plan[]
  /** Learning paths (#530): the state summary reads their progress; missing where a surface has none. */
  paths?: LearningPath[]
  /** Saved interview stories (#354) and offers (#358); missing where a surface has none. */
  stories?: Story[]
  offers?: Offer[]
  /** Draft messages (#513): the state summary reads which notes to a contact are due a follow-up. */
  drafts?: Draft[]
  /** The network log and events (#526): the state summary reads This week's steps from them, by contact id. */
  interactions?: Interaction[]
  events?: NetworkEvent[]
  /** The person's LinkedIn text, when they gave it, for writeLinkedInEdits. */
  linkedin?: { headline: string; about: string; positions: { id: Id; description: string }[] }
  today: Date
  /** The coach writing this turn, and the coaches that are on: `handOver` offers only another one of those (#352). */
  coach?: string
  coaches?: string[]
  rt?: Runtime
  signal?: AbortSignal
}

/** A card a propose tool returns: the person's action on it writes the change (PRD 10). */
export interface CardRef {
  card: string
  [k: string]: unknown
}

export interface Tool<I = unknown, O = unknown> {
  name: string
  kind: ToolKind
  /** What Claude reads to decide when to call it. */
  description: string
  /** What Claude passes; the person's data comes from the context, never from Claude. */
  input: z.ZodType<I>
  output: z.ZodType<O>
  /** The checks its output has been through, named for docs/specs/chat.md. */
  checks: string[]
  /** Set when the result holds posting, page or resume text: it goes back to Claude inside `asData` (#326). */
  fence?: string
  run(ctx: ToolContext, input: I): O | Promise<O>
}

/** Declares a tool with its input and output types tied to its schemas. */
export const tool = <I, O>(t: Tool<I, O>): Tool<I, O> => t
