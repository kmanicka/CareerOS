import type { Id, Rec } from '../../model/types'

export type LineProblem =
  'no-basis' | 'unknown-record' | 'rejected-record' | 'number-not-in-records' | 'term-not-in-records'

export type LineContext = {
  /** Names of the person's skills that are not rejected: a skill may be named in any line, as its whole name. */
  skills?: string[]
  personName?: string
  /** Records, beyond those the line rests on, whose wording may supply its terms (the line's position). */
  extraIds?: Id[]
}

/** A problem a rule found: its code and, for a word or term, the word. */
export type RuleProblem = { problem: LineProblem; term?: string }
export type LineFailure = { ok: false } & RuleProblem

/**
 * One honesty rule for a line. It is given the line, the records it rests on that exist, the records named in
 * `context.extraIds` that exist, and the context. It returns the problem it finds, or undefined when the line passes it.
 */
export type LineRule = (
  line: { text: string; restsOn: Id[] },
  recs: Rec[],
  extra: Rec[],
  context?: LineContext
) => RuleProblem | undefined
