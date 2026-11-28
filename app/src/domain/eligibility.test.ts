import { describe, expect, it } from 'vitest'
import { answerKey, gateKind, meets } from './eligibility'
import { createRepo } from '../model/repo'
import { exportBackup, importBackup } from '../model/backup'
import { localRuntime } from '../runtime/local'

describe('the kind of a must-have (#47)', () => {
  it.each([
    ['Legally authorized to work in the United States without sponsorship', 'work-authorization'],
    ['Must have the right to work in the UK', 'work-authorization'],
    ['Willing to relocate to Denver', 'relocation'],
    ['On-site three days a week in Chicago', 'onsite'],
    ['Up to 25% travel', 'travel'],
    ['Active TS/SCI clearance', 'clearance'],
    ['Registered nurse licence in Texas', 'licence'],
    ['Fluent Spanish', 'language'],
    ['Based in the Austin area', 'location'],
    ['Available to start within 30 days', 'notice'],
    ['Five years of SQL', 'other']
  ])('reads "%s" as %s', (text, kind) => {
    expect(gateKind(text)).toBe(kind)
  })
  it('keeps one answer for every work-authorization question, and one per wording for the rest', () => {
    expect(answerKey({ text: 'Authorized to work in the US' })).toBe(
      answerKey({ text: 'Must be eligible to work in the US' })
    )
    expect(answerKey({ text: 'On-site 3 days a week' })).not.toBe(answerKey({ text: 'On-site 5 days a week' }))
  })
  it('takes "with sponsorship" as meeting it only where the job does not rule sponsorship out', () => {
    expect(meets({ text: 'Authorized to work in the US' }, 'with-sponsorship')).toBe(true)
    expect(meets({ text: 'Authorized to work in the US without sponsorship' }, 'with-sponsorship')).toBe(false)
    expect(meets({ text: 'We are unable to sponsor visas' }, 'with-sponsorship')).toBe(false)
    expect(meets({ text: 'anything' }, 'no')).toBe(false)
  })
})

describe('answers are kept, backed up and wiped with the rest (#47)', () => {
  const a = {
    key: 'work-authorization',
    kind: 'work-authorization' as const,
    asked: 'Authorized to work in the US',
    answer: 'yes' as const,
    updatedAt: 'x'
  }
  it('saves, replaces and removes an answer by its key', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.setAnswer(a)
    await repo.setAnswer({ ...a, answer: 'no' })
    expect(await repo.answers()).toEqual([{ ...a, answer: 'no' }])
    await repo.removeAnswer(a.key)
    expect(await repo.answers()).toEqual([])
  })
  it('round-trips through a backup, and a wipe removes it', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.setAnswer(a)
    const json = await exportBackup(repo)
    await repo.wipe()
    expect(await repo.answers()).toEqual([])
    expect(await importBackup(repo, json)).toEqual({ ok: true })
    expect(await repo.answers()).toEqual([a])
  })
})
