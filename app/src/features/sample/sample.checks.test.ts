import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../../ai/task'
import { writeResume } from '../../ai/tasks/writeResume'
import { buildSample } from './sample'
import { APPLY_RESUME_ANSWER, SAMPLE_APPLY, SAMPLE_RECORDS } from './sampleData'

const lines = (s: ReturnType<typeof buildSample>) =>
  s.jobs[0].resume?.page.sections.flatMap((sec) => sec.groups.flatMap((g) => g.lines.map((l) => l.line.text))) ?? []

describe('the sample', () => {
  const sample = buildSample()
  const [apply, skip] = sample.jobs

  it('is one made-up person with example contact details and two made-up jobs', () => {
    const person = sample.records.find((r) => r.kind === 'person')
    expect(person).toMatchObject({ name: 'Maya Patel', email: 'maya.patel@example.com' })
    expect(person?.kind === 'person' && person.phone).toMatch(/555/)
    expect(sample.jobs.map((j) => j.target.company)).toEqual(['Harbor Pay', 'Globex'])
  })

  it('reads the first job as worth applying to, and writes a resume for it', () => {
    expect(apply.fit.verdict).toBe('apply')
    expect(apply.resume?.page.name).toBe('Maya Patel')
    expect(lines(sample)).toContain('Led the migration to usage-based pricing and added $2.4M ARR in two quarters.')
    // Education comes from the records, as on a real resume.
    expect(lines(sample)).toContain('Master of Business Administration, Lakeshore University, 2023')
  })

  it('has exactly one line the check refuses: a raised figure, with why', () => {
    expect(apply.resume?.left).toEqual([
      expect.objectContaining({
        text: 'Added $3M ARR in one quarter by moving customers to usage-based pricing.',
        reason: 'number',
        restsOn: ['sample_ach_pricing']
      })
    ])
    expect(lines(sample).some((t) => t.includes('$3M'))).toBe(false)
    // Every kept line passes the line check as it is laid out.
    const problems = apply.resume?.page.sections.flatMap((s) => s.groups.flatMap((g) => g.lines.map((l) => l.problem)))
    expect(problems?.every((p) => p === null)).toBe(true)
  })

  it('reads the second job as one to skip, with its reason kept', () => {
    expect(skip.fit.verdict).toBe('skip')
    expect(skip.fit.reason).toMatch(/leading product managers/)
    expect(skip.resume).toBeUndefined()
  })

  it('is decided by the real check, not by the sample: the same refused line is refused by writeResume', () => {
    const out = checkAnswer(writeResume, APPLY_RESUME_ANSWER, {
      target: SAMPLE_APPLY,
      fit: { id: 'f', targetId: SAMPLE_APPLY.id, createdAt: '', items: [], gaps: [], verdict: 'apply', reason: '' },
      records: SAMPLE_RECORDS
    })
    expect(out?.dropped).toBe(1)
    // Take the fact away and the line that rested on it is refused too.
    const without = checkAnswer(writeResume, APPLY_RESUME_ANSWER, {
      target: SAMPLE_APPLY,
      fit: { id: 'f', targetId: SAMPLE_APPLY.id, createdAt: '', items: [], gaps: [], verdict: 'apply', reason: '' },
      records: SAMPLE_RECORDS.filter((r) => r.id !== 'sample_ach_squad')
    })
    expect(without?.left?.map((l) => l.text)).toContain(
      'Lead a squad of six engineers, a designer and an analyst, and own a $400,000 budget.'
    )
  })

  it('is the same every time it is built', () => {
    expect(buildSample()).toEqual(sample)
  })
})

describe('checkAnswer', () => {
  it('returns null for an answer of the wrong shape', () => {
    expect(
      checkAnswer(writeResume, { lines: 'nope' }, { target: SAMPLE_APPLY, fit: {} as never, records: [] })
    ).toBeNull()
  })
})
