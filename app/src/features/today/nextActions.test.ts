import { describe, expect, it } from 'vitest'
import type { FitRead, Rec, ResumeDoc, Target } from '../../model/types'
import { nextActions } from './nextActions'

const T = '2026-11-01T00:00:00.000Z'
const TODAY = '2026-11-26'
const target = (id: string, over: Partial<Target> = {}): Target => ({
  id,
  sourceId: `src_${id}`,
  company: `Co${id}`,
  role: `Role${id}`,
  requirements: [],
  knockouts: [],
  tier: 1,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Send the note',
  status: 'To apply',
  addedAt: T,
  ...over
})
const req = [{ id: 'r1', text: 'SQL', tier: 'core' as const, quote: 'SQL' }]
const fit = (targetId: string, verdict: FitRead['verdict'] = 'apply'): FitRead => ({
  id: `fit_${targetId}`,
  targetId,
  items: [],
  gaps: [],
  verdict,
  reason: 'x',
  createdAt: T
})
const skill = (id: string, review: Rec['prov']['review']): Rec => ({
  id,
  kind: 'skill',
  name: id,
  updatedAt: T,
  prov: { sourceId: 's', quote: id, review }
})
const resume = (targetId: string, restsOn: string[]): ResumeDoc => ({
  id: `res_${targetId}`,
  targetId,
  createdAt: T,
  lines: [{ id: 'l1', section: 'skills', text: 'x', restsOn, needsConfirm: false }]
})

describe('nextActions', () => {
  it('asks for a read when a job has requirements and no fit read', () => {
    const out = nextActions([target('a', { tier: 3, requirements: req, nextStep: 'Read the fit' })], [], [], TODAY, [])
    expect(out).toEqual([{ kind: 'run-fit', targetId: 'a', text: 'Read the fit for Rolea at Coa' }])
  })

  it('offers a resume when the fit says apply and none exists', () => {
    const out = nextActions([target('a', { requirements: req })], [], [], TODAY, [fit('a')])
    expect(out).toEqual([{ kind: 'build-resume', targetId: 'a', text: 'Write your resume for Coa' }])
  })

  it('offers no resume when the fit says skip', () => {
    const out = nextActions([target('a', { requirements: req, tier: 2 })], [], [], TODAY, [fit('a', 'skip')])
    expect(out.map((a) => a.kind)).toEqual(['next-step'])
  })

  it("gives the target's own next step with the company once a resume exists", () => {
    const out = nextActions([target('a', { requirements: req })], [], [resume('a', [])], TODAY, [fit('a')])
    expect(out).toEqual([{ kind: 'next-step', targetId: 'a', text: 'Send the note · Coa' }])
  })

  it('without fit reads, infers them from the default next step and the tier', () => {
    const unread = target('a', { tier: 3, requirements: req, nextStep: 'Read the fit' })
    const skipped = target('b', { tier: 4, requirements: req, nextStep: 'Nothing to do' })
    const out = nextActions([unread, skipped, target('c', { tier: 1, requirements: req })], [], [], TODAY)
    expect(out.map((a) => [a.kind, a.targetId])).toEqual([
      ['build-resume', 'c'],
      ['run-fit', 'a']
    ])
  })

  it('puts facts a resume relies on first, counting each unreviewed fact once', () => {
    const recs = [
      skill('k1', 'unreviewed'),
      skill('k2', 'unreviewed'),
      skill('k3', 'confirmed'),
      skill('k4', 'rejected')
    ]
    const out = nextActions([target('a')], recs, [resume('a', ['k1', 'k2', 'k1', 'k3', 'k4'])], TODAY, [fit('a')])
    expect(out[0]).toEqual({
      kind: 'review-facts',
      targetId: 'a',
      text: 'Confirm 2 facts your resume for Coa relies on'
    })
    expect(out[1].kind).toBe('next-step')
  })

  it('says "fact" for one', () => {
    const out = nextActions([target('a')], [skill('k1', 'unreviewed')], [resume('a', ['k1'])], TODAY, [fit('a')])
    expect(out[0].text).toBe('Confirm 1 fact your resume for Coa relies on')
  })

  it('uses only the newest resume of a job', () => {
    const old = { ...resume('a', ['k1']), id: 'old', createdAt: '2026-10-01T00:00:00.000Z' }
    const out = nextActions([target('a')], [skill('k1', 'unreviewed')], [old, resume('a', [])], TODAY, [fit('a')])
    expect(out.map((a) => a.kind)).toEqual(['next-step'])
  })

  it('orders tier 1 before tier 2 before tier 3 and drops tier 4', () => {
    const ts = [
      target('t3', { tier: 3, requirements: req, nextStep: 'Read the fit' }),
      target('t2', { tier: 2 }),
      target('t4', { tier: 4 }),
      target('t1', { tier: 1 })
    ]
    const out = nextActions(ts, [], [resume('t1', []), resume('t2', [])], TODAY, [fit('t1'), fit('t2')])
    expect(out.map((a) => a.targetId)).toEqual(['t1', 't2', 't3'])
  })

  it('skips jobs that are finished with', () => {
    const ts = (['Rejected', 'Withdrawn', 'Skipped', 'Offer'] as const).map((status, i) => target(`s${i}`, { status }))
    const recs = [skill('k1', 'unreviewed')]
    const docs = ts.map((t) => resume(t.id, ['k1']))
    expect(
      nextActions([...ts, target('ok', { status: 'Applied' })], recs, docs, TODAY, []).map((a) => a.targetId)
    ).toEqual(['ok'])
  })

  it('keeps at most seven', () => {
    const ts = Array.from({ length: 12 }, (_, i) => target(`n${i}`))
    expect(nextActions(ts, [], [], TODAY)).toHaveLength(7)
  })

  it('has nothing for a job with no next step and nothing to read', () => {
    expect(nextActions([target('a', { nextStep: '' })], [], [], TODAY)).toEqual([])
  })
})
