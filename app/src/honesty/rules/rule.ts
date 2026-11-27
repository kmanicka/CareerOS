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

export type LineFailure = { ok: false; problem: LineProblem; term?: string }

/** What a rule is given: the line, the records it rests on (those that exist), every record by id, and the context. */
export type RuleInput = {
  line: { text: string; restsOn: Id[] }
  recs: Rec[]
  byId: Map<Id, Rec>
  context?: LineContext
}

/** One honesty rule for a line: the problem it finds, or undefined when the line passes it. */
export type LineRule = (input: RuleInput) => LineFailure | undefined
