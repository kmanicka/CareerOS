import { describe, expect, it } from 'vitest'
import type { Rec } from '../model/types'
import { aRecord } from '../test/builders'
import { ach, map, skill } from '../test/lines'
import { checkLine, numbersIn } from './checks'

describe('checkLine', () => {
  it('passes when figures are in the record text', () => {
    const m = map(ach('a1', 'Cut costs by 30% in two quarters'))
    expect(checkLine({ text: 'Cut costs 30%', restsOn: ['a1'] }, m)).toEqual({ ok: true, needsConfirm: false })
  })
  it('refuses a figure the record does not have', () => {
    const m = map(ach('a1', 'Cut costs by 20%'))
    expect(checkLine({ text: 'Cut costs 30%', restsOn: ['a1'] }, m)).toEqual({
      ok: false,
      problem: 'number-not-in-records'
    })
  })
  it('reads the achievement numbers list too', () => {
    const m = map(ach('a1', 'Cut costs', ['30%']))
    expect(checkLine({ text: 'Cut costs 30%', restsOn: ['a1'] }, m).ok).toBe(true)
  })
  it('combines figures across records', () => {
    const m = map(ach('a1', 'Led 12 engineers'), ach('a2', 'Saved $1.2M'))
    expect(checkLine({ text: 'Led 12 engineers and saved $1.2M', restsOn: ['a1', 'a2'] }, m).ok).toBe(true)
    expect(checkLine({ text: 'Led 12 engineers and saved $1.2M', restsOn: ['a1'] }, m)).toEqual({
      ok: false,
      problem: 'number-not-in-records'
    })
  })
  it('does not let a unit differ', () => {
    const m = map(ach('a1', 'Cut costs by 40'))
    expect(checkLine({ text: 'Cut costs 40%', restsOn: ['a1'] }, m).ok).toBe(false)
    const m2 = map(ach('a2', 'Cut costs by 40%'))
    expect(checkLine({ text: 'Cut costs 40', restsOn: ['a2'] }, m2).ok).toBe(false)
  })
  it('does not use numbers from records the line does not rest on', () => {
    const m = map(ach('a1', 'Cut costs'), ach('a2', 'Grew sales 50%'))
    expect(checkLine({ text: 'Cut costs 50%', restsOn: ['a1'] }, m).ok).toBe(false)
  })
  it('does not read numbers from prov, id or updatedAt', () => {
    const r = ach('a99', 'Cut costs')
    r.prov.quote = 'cut costs 77%'
    r.updatedAt = '2088-05-05T10:30:00'
    const m = map(r)
    expect(checkLine({ text: 'Cut costs 77%', restsOn: ['a99'] }, m).ok).toBe(false)
    expect(checkLine({ text: 'Cut costs 99', restsOn: ['a99'] }, m).ok).toBe(false)
  })
  it('reads all string fields of other kinds', () => {
    const p: Rec = aRecord('position', { id: 'p1', organization: 'Acme 24', title: 'Lead' })
    expect(checkLine({ text: 'Lead at Acme 24', restsOn: ['p1'] }, map(p)).ok).toBe(true)
    expect(checkLine({ text: 'Lead at Acme 25', restsOn: ['p1'] }, map(p)).ok).toBe(false)
  })
  it('passes a line with no figures', () => {
    expect(checkLine({ text: 'Led the team', restsOn: ['s1'] }, map(skill('s1', 'Leadership'))).ok).toBe(true)
  })
  it('refuses no basis, unknown and rejected records', () => {
    const m = map(ach('a1', 'x 30%', [], 'rejected'), ach('a2', 'y'))
    expect(checkLine({ text: 'Cut costs', restsOn: [] }, m)).toEqual({ ok: false, problem: 'no-basis' })
    expect(checkLine({ text: 'Cut costs', restsOn: ['zz'] }, m)).toEqual({ ok: false, problem: 'unknown-record' })
    expect(checkLine({ text: 'Cut costs 30%', restsOn: ['a1'] }, m)).toEqual({ ok: false, problem: 'rejected-record' })
  })
  it('orders problems: no-basis, unknown, rejected, number', () => {
    const m = map(ach('a1', 'x', [], 'rejected'), ach('a2', 'y'))
    expect(checkLine({ text: 'z 99%', restsOn: ['a1', 'zz'] }, m)).toEqual({ ok: false, problem: 'unknown-record' })
    expect(checkLine({ text: 'z 99%', restsOn: ['a2', 'a1'] }, m)).toEqual({ ok: false, problem: 'rejected-record' })
    expect(checkLine({ text: 'z 99%', restsOn: ['a2'] }, m)).toEqual({ ok: false, problem: 'number-not-in-records' })
  })
  it('needs confirm when any record is unreviewed', () => {
    const m = map(ach('a1', 'Cut 30%', [], 'unreviewed'), ach('a2', 'y'))
    expect(checkLine({ text: 'Cut 30%', restsOn: ['a1'] }, m)).toEqual({ ok: true, needsConfirm: true })
    expect(checkLine({ text: 'Cut 30%', restsOn: ['a2', 'a1'] }, m)).toEqual({ ok: true, needsConfirm: true })
  })
})

describe('checkLine evidence', () => {
  const pos = (extra: object): Rec => aRecord('position', { id: 'p1', organization: 'Acme', title: 'Lead', ...extra })
  const ok = (text: string, r: Rec) => checkLine({ text, restsOn: [r.id] }, map(r)).ok
  it('year or currency-year figures need a record', () => {
    expect(ok('Saved $2000 in fees', ach('a1', 'Cut costs'))).toBe(false)
    expect(ok('Processed 2000 orders daily', ach('a1', 'Cut costs'))).toBe(false)
    expect(ok('Managed 1999 accounts', ach('a1', 'Cut costs'))).toBe(false)
    expect(ok('Managed 1999 accounts', ach('a1', 'Managed 1999 accounts'))).toBe(true)
  })
  it('dates, phone, email and url are not evidence for figures', () => {
    expect(ok('Led a team of 12', pos({ start: '2018-12' }))).toBe(false)
    expect(ok('Led a team of 12', pos({ end: '2018-12' }))).toBe(false)
    const person: Rec = aRecord('person', {
      id: 'p1',
      name: 'Jordan Rivera',
      phone: '+1 555 0100',
      email: 'j12@acme.test'
    })
    expect(ok('Grew 555 accounts', person)).toBe(false)
    expect(ok('Grew 12 accounts', person)).toBe(false)
    const link: Rec = aRecord('link', { id: 'p1', label: 'Site', url: 'https://acme.test/u/12' })
    expect(ok('Led 12 engineers', link)).toBe(false)
    const edu: Rec = aRecord('education', { id: 'p1', school: 'Globex U', end: '2012-05' })
    expect(ok('Led 12 engineers', edu)).toBe(false)
    const cred: Rec = aRecord('credential', { id: 'p1', name: 'PMP', issued: '2020-03' })
    expect(ok('Led 20 engineers', cred)).toBe(false)
  })
  it('descriptive fields are evidence', () => {
    const person: Rec = aRecord('person', {
      id: 'p1',
      name: 'Jordan',
      headline: 'Head of 40 teams',
      location: 'Zone 7'
    })
    expect(ok('Head of 40 teams', person)).toBe(true)
    expect(ok('Zone 7', person)).toBe(true)
  })
  it('a year line token is supported by the year of a date field only', () => {
    expect(ok('Joined in 2018', pos({ start: '2018-12' }))).toBe(true)
    expect(ok('Moved on in 2021', pos({ start: '2018-12', end: '2021' }))).toBe(true)
    expect(ok('Joined in 2019', pos({ start: '2018-12' }))).toBe(false)
    expect(ok('Processed 2000 orders', pos({ start: '2018-12' }))).toBe(false)
    expect(ok('Graduated 2012', aRecord('education', { id: 'p1', school: 'G', end: '2012-05' }))).toBe(true)
    expect(ok('Certified 2020', aRecord('credential', { id: 'p1', name: 'PMP', issued: '2020-03' }))).toBe(true)
    expect(ok('Joined in 2018%', pos({ start: '2018-12' }))).toBe(false)
  })
})

describe('figures that used to escape the number check (review A, probe r2)', () => {
  const a = ach('a', 'Grew signups through referrals')
  const m = map(a)
  it('refuses a line with a non-ASCII decimal digit', () => {
    for (const t of ['Grew signups by ٤٠٪ through referrals', 'Grew signups by ४० percent through referrals']) {
      expect(checkLine({ text: t, restsOn: ['a'] }, m), t).toMatchObject({
        ok: false,
        problem: 'number-not-in-records'
      })
    }
  })
  it('reads a single x before digits as a multiplier', () => {
    expect(numbersIn('Grew signups x10 through referrals')).toEqual(['10x'])
    expect(checkLine({ text: 'Grew signups x10 through referrals', restsOn: ['a'] }, m)).toMatchObject({
      ok: false,
      problem: 'number-not-in-records'
    })
    expect(
      checkLine(
        { text: 'Grew signups x10 through referrals', restsOn: ['b'] },
        map(ach('b', 'Grew signups 10x through referrals'))
      ).ok
    ).toBe(true)
    expect(numbersIn('Q3 and H2 plans')).toEqual([])
  })
})
