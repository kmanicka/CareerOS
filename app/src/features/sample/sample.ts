import { checkAnswer } from '../../ai/task'
import { assessFit, type FitAnswer } from '../../ai/tasks/assessFit'
import { writeResume, type LeftOut } from '../../ai/tasks/writeResume'
import { jobVerdict, type DealBreakerCheck, type JobVerdict } from '../../domain/dealBreakers'
import { arrange, type Arranged } from '../../export/resumeModel'
import type { EligibilityAnswer, FitRead, Rec, ResumeDoc, Target } from '../../model/types'
import { SAMPLE_PEOPLE, type SamplePerson } from './samplePeople'
import {
  APPLY_FIT_ANSWER,
  APPLY_RESUME_ANSWER,
  SAMPLE_APPLY,
  SAMPLE_RECORDS,
  SAMPLE_SKIP,
  SKIP_FIT_ANSWER
} from './sampleData'

export interface SampleJob {
  target: Target
  fit: FitAnswer
  /** The deal-breakers and the one verdict, settled by code as on a real job (`jobVerdict`). */
  verdict: JobVerdict
  /** The words under a deal-breaker, where the made-up person's situation says more than the job's words. */
  notes?: Partial<Record<DealBreakerCheck, string>>
  /** The tailored resume, as the check left it, and the lines it left out with why. Only for a job worth applying to. */
  resume?: { page: Arranged; left: LeftOut[] }
}
export interface Sample {
  records: Rec[]
  jobs: SampleJob[]
}

const today = new Date('2026-11-01T00:00:00.000Z')

const fitFor = (target: Target, raw: unknown, records: Rec[] = SAMPLE_RECORDS, answers: EligibilityAnswer[] = []) => {
  const fit = checkAnswer(assessFit, raw, { target, records, direction: null, answers })
  if (!fit) throw new Error(`sample fit for ${target.id} does not match the schema`)
  return { fit, verdict: jobVerdict(target, fit, records, answers, null, today) }
}

/**
 * The sample, worked out fresh each time: the answers written ahead of time go through the same schema and checks as a
 * real answer from Claude (`checkAnswer`), and the resume is laid out by the same code as a real one. Nothing is sent
 * to Claude and nothing is read from or written to the person's store.
 */
export function buildSample(): Sample {
  const apply = fitFor(SAMPLE_APPLY, APPLY_FIT_ANSWER)
  const applyFit = apply.fit
  const fit: FitRead = { ...applyFit, id: 'sample_fit', targetId: SAMPLE_APPLY.id, createdAt: '' }
  const written = checkAnswer(writeResume, APPLY_RESUME_ANSWER, { target: SAMPLE_APPLY, fit, records: SAMPLE_RECORDS })
  if (!written) throw new Error('sample resume does not match the schema')
  const doc: ResumeDoc = {
    id: 'sample_resume_doc',
    targetId: SAMPLE_APPLY.id,
    createdAt: '',
    lines: written.lines.map((l, i) => ({ ...l, id: `sample_line_${i}`, needsConfirm: l.needsConfirm ?? false }))
  }
  return {
    records: SAMPLE_RECORDS,
    jobs: [
      {
        target: SAMPLE_APPLY,
        ...apply,
        resume: { page: arrange(doc, SAMPLE_RECORDS), left: written.left ?? [] }
      },
      { target: SAMPLE_SKIP, ...fitFor(SAMPLE_SKIP, SKIP_FIT_ANSWER) }
    ]
  }
}

/** Someone like me (us-tech design): one made-up person and one job, the fit read checked like a real answer. */
export interface OtherSample {
  id: SamplePerson['id']
  records: Rec[]
  jobs: SampleJob[]
}
export const buildOthers = (): OtherSample[] =>
  SAMPLE_PEOPLE.map((p) => ({
    id: p.id,
    records: p.records,
    jobs: [
      {
        target: p.target,
        ...fitFor(p.target, p.fit, p.records, p.answers),
        ...(p.notes ? { notes: p.notes } : {})
      }
    ]
  }))
