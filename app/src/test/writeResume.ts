// Shared input for the writeResume task tests: Jordan's records, the fit and the Acme job. Only tests import this file.
import answer from '../../fixtures/ai/writeResume.acme.json'
import { writeResume, type ResumeInput, type WriteAnswer } from '../ai/tasks/writeResume'
import { FIT, RESUME_RECORDS, TARGET } from './fixtures/resumeFixtures'

export const input = (over: Partial<ResumeInput> = {}): ResumeInput => ({
  target: TARGET,
  fit: FIT,
  records: RESUME_RECORDS,
  ...over
})
/** A fresh copy of Claude's resume answer for the Acme job. */
export const fresh = () => JSON.parse(JSON.stringify(answer)) as WriteAnswer
export type Line = WriteAnswer['lines'][number]
/** Run the honesty check on an answer, as runTask does. */
export const run = (a: unknown, i: ResumeInput = input()) => writeResume.check!(writeResume.schema.parse(a), i)
/** Check an answer with only these lines, each a summary line resting on the pricing achievement unless given. */
export const only = (lines: Partial<Line>[], i?: ResumeInput) =>
  run(
    {
      lines: lines.map((l) => ({ section: 'summary', text: 'Led pricing work.', restsOn: ['rec_ach_pricing'], ...l }))
    },
    i
  )
export const texts = (out: { lines: { text: string }[] }) => out.lines.map((l) => l.text)
