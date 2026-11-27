import { describe, expect, it } from 'vitest'
import type { Rec, Source, Target } from '../../model/types'
import { firstUndone, isFirstRun, stepsDone, type Progress } from './steps'

const src = (kind: Source['kind']): Source => ({ id: `s_${kind}`, kind, name: 'n', text: 't', addedAt: 'x' })
const rec = (review: Rec['prov']['review']): Rec => ({
  id: 'r',
  kind: 'skill',
  name: 'SQL',
  updatedAt: 'x',
  prov: { sourceId: 's', quote: 'SQL', review }
})
const tgt = { id: 't' } as Target
const base: Progress = { direction: null, sources: [], records: [], targets: [] }

describe('first-run steps', () => {
  it('start with nothing done, at step one', () => {
    expect(stepsDone(base)).toEqual([false, false, false])
    expect(firstUndone(base)).toBe(0)
  })
  it('step 1 is done once a direction exists, answered or skipped', () => {
    expect(stepsDone({ ...base, direction: { wants: 'x', limits: '', skipped: false } })[0]).toBe(true)
    expect(stepsDone({ ...base, direction: { wants: '', limits: '', skipped: true } })[0]).toBe(true)
  })
  it('step 2 is done by a resume source or by any record that is not rejected', () => {
    expect(stepsDone({ ...base, sources: [src('resume')] })[1]).toBe(true)
    expect(stepsDone({ ...base, sources: [src('posting')] })[1]).toBe(false)
    expect(stepsDone({ ...base, records: [rec('unreviewed')] })[1]).toBe(true)
    expect(stepsDone({ ...base, records: [rec('rejected')] })[1]).toBe(false)
  })
  it('step 3 is done by a target', () => {
    expect(stepsDone({ ...base, targets: [tgt] })[2]).toBe(true)
  })
  it('resumes at the first step not done, and reports all done as 3', () => {
    const d = { wants: '', limits: '', skipped: true }
    expect(firstUndone({ ...base, direction: d })).toBe(1)
    expect(firstUndone({ ...base, direction: d, records: [rec('confirmed')] })).toBe(2)
    expect(firstUndone({ ...base, direction: null, records: [rec('confirmed')], targets: [tgt] })).toBe(0)
    expect(firstUndone({ direction: d, sources: [], records: [rec('confirmed')], targets: [tgt] })).toBe(3)
  })
  it('is a first run only with no sources, no records, no targets and setup not skipped', () => {
    expect(isFirstRun(base, false)).toBe(true)
    expect(isFirstRun({ ...base, direction: { wants: 'x', limits: '', skipped: false } }, false)).toBe(true)
    expect(isFirstRun(base, true)).toBe(false)
    expect(isFirstRun({ ...base, sources: [src('typed')] }, false)).toBe(false)
    expect(isFirstRun({ ...base, records: [rec('rejected')] }, false)).toBe(false)
    expect(isFirstRun({ ...base, targets: [tgt] }, false)).toBe(false)
  })
})
