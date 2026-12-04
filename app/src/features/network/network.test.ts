// The Network tab's views and the contact form's rules (#524, PRD v2.5 7.1, 7.4).
import { describe, expect, it } from 'vitest'
import type { Contact, Interaction } from '../../model/types'
import { AT, aTarget } from '../../test/builders'
import {
  addTag,
  byCompany,
  cleanForm,
  cleanLog,
  dueThisWeek,
  formOf,
  jobsAt,
  jobsFor,
  logFormOf,
  logOf,
  search,
  sortContacts,
  warmContacts,
  weekEnd,
  withFields
} from './network'

const person = (id: string, over: Partial<Contact> = {}): Contact => ({
  id,
  name: id,
  company: 'Acme',
  addedAt: AT,
  updatedAt: AT,
  ...over
})
const names = (cs: Contact[]) => cs.map((c) => c.name)
// Thursday, December 3, 2026.
const THU = new Date(2026, 11, 3, 15, 0)

describe('Due this week', () => {
  it('ends on Sunday, and a Sunday is its own week’s end', () => {
    expect(weekEnd(THU)).toBe('2026-12-06')
    expect(weekEnd(new Date(2026, 11, 6))).toBe('2026-12-06')
    expect(weekEnd(new Date(2026, 11, 7))).toBe('2026-12-13')
  })

  it('lists next steps due by Sunday, late ones too, soonest first; none without a day', () => {
    const cs = [
      person('Lena', { nextStep: { text: 'Send case studies', due: '2026-12-03' } }),
      person('Priya', { nextStep: { text: 'Ask about Payments', due: '2026-12-05' } }),
      person('Late', { nextStep: { text: 'Overdue', due: '2026-11-20' } }),
      person('Next week', { nextStep: { text: 'Later', due: '2026-12-07' } }),
      person('No day', { nextStep: { text: 'Some day' } }),
      person('None')
    ]
    expect(names(dueThisWeek(cs, THU))).toEqual(['Late', 'Lena', 'Priya'])
  })
})

describe('Warm', () => {
  it('lists close and know-well contacts, the longest since last contact first', () => {
    const cs = [
      person('Priya', { warmth: 'know-well', lastContact: '2026-10-02' }),
      person('Sofia', { warmth: 'close', lastContact: '2026-08-30' }),
      person('Never', { warmth: 'close' }),
      person('Met', { warmth: 'met-once', lastContact: '2026-01-01' }),
      person('Unset')
    ]
    expect(names(warmContacts(cs))).toEqual(['Never', 'Sofia', 'Priya'])
  })
})

describe('By company', () => {
  it('groups people by company with the saved jobs there; open jobs where they know no one are listed apart', () => {
    const cs = [
      person('Priya', { company: 'Stripe' }),
      person('Ben', { company: 'stripe, inc.' }),
      person('Hannah', { company: 'Coinbase' })
    ]
    const ts = [
      aTarget({ id: 't1', company: 'Stripe', role: 'Payments' }),
      aTarget({ id: 't2', company: 'Snowflake' }),
      aTarget({ id: 't3', company: 'Airbnb', status: 'Rejected' })
    ]
    const { groups, alone } = byCompany(cs, ts, [])
    expect(groups.map((g) => [g.company, names(g.people), g.jobs.map((t) => t.id)])).toEqual([
      ['stripe, inc.', ['Ben', 'Priya'], ['t1']],
      ['Coinbase', ['Hannah'], []]
    ])
    expect(alone.map((t) => t.id)).toEqual(['t2'])
  })

  it('matches a company through another spelling the person saved', () => {
    const { groups } = byCompany(
      [person('Ana', { company: 'IBM' })],
      [aTarget({ company: 'International Business Machines' })],
      [['IBM', 'International Business Machines']]
    )
    expect(groups[0].jobs).toHaveLength(1)
  })

  it('a contact’s page lists the jobs at their company and any other linked to them', () => {
    const ts = [
      aTarget({ id: 'here' }),
      aTarget({ id: 'linked', company: 'Globex' }),
      aTarget({ id: 'other', company: 'Initech' })
    ]
    expect(jobsFor(person('Priya', { targetIds: ['linked'] }), ts, []).map((t) => t.id)).toEqual(['here', 'linked'])
    expect(jobsAt('acme', ts, []).map((t) => t.id)).toEqual(['here'])
    expect(jobsAt('  ', ts, [])).toEqual([])
  })
})

describe('All', () => {
  const cs = [
    person('Priya Shah', { company: 'Stripe', role: 'Staff Engineer', tags: ['payments'], lastContact: '2026-10-02' }),
    person('Ben Whitaker', {
      company: 'Stripe',
      tags: ['KubeCon'],
      lastContact: '2026-09-18',
      nextStep: { text: 'x', due: '2026-12-20' }
    }),
    person('José Ruiz', { company: 'Figma', nextStep: { text: 'y', due: '2026-12-04' } })
  ]

  it('searches name, company, role and tags, ignoring case and accents', () => {
    expect(names(search(cs, 'stripe'))).toEqual(['Priya Shah', 'Ben Whitaker'])
    expect(names(search(cs, 'jose'))).toEqual(['José Ruiz'])
    expect(names(search(cs, 'kubecon'))).toEqual(['Ben Whitaker'])
    expect(names(search(cs, 'staff eng'))).toEqual(['Priya Shah'])
    expect(search(cs, '  ')).toBe(cs)
  })

  it('sorts by last contact (newest first), name, company or next step date, with the ones without last', () => {
    expect(names(sortContacts(cs, 'last'))).toEqual(['Priya Shah', 'Ben Whitaker', 'José Ruiz'])
    expect(names(sortContacts(cs, 'name'))).toEqual(['Ben Whitaker', 'José Ruiz', 'Priya Shah'])
    expect(names(sortContacts(cs, 'company'))).toEqual(['José Ruiz', 'Ben Whitaker', 'Priya Shah'])
    expect(names(sortContacts(cs, 'next'))).toEqual(['José Ruiz', 'Ben Whitaker', 'Priya Shah'])
  })
})

describe('the contact form', () => {
  const filled = { ...formOf(), name: ' Ben  Whitaker ', company: 'Stripe' }

  it('needs a name, then a company, then words for a next step that has a date', () => {
    expect(cleanForm({ ...filled, name: ' ' }, [])).toEqual({ ok: false, problem: 'name' })
    expect(cleanForm({ ...filled, company: '' }, [])).toEqual({ ok: false, problem: 'company' })
    expect(cleanForm({ ...filled, nextDue: '2026-12-09' }, [])).toEqual({ ok: false, problem: 'step' })
  })

  it('keeps what was set, trimmed, and nothing for what was left empty', () => {
    const r = cleanForm(
      {
        ...filled,
        role: 'Staff SRE',
        relationship: 'peer',
        warmth: 'met-once',
        lastContact: '2026-09-18',
        nextStep: ' Ask about the SRE team ',
        nextDue: '2026-12-09',
        targetIds: ['t1', 'not-at-stripe'],
        tags: ['KubeCon', 'kubecon', ' SRE '],
        note: 'Met at KubeCon.'
      },
      ['t1']
    )
    expect(r).toEqual({
      ok: true,
      fields: {
        name: 'Ben Whitaker',
        company: 'Stripe',
        role: 'Staff SRE',
        note: 'Met at KubeCon.',
        relationship: 'peer',
        warmth: 'met-once',
        lastContact: '2026-09-18',
        nextStep: { text: 'Ask about the SRE team', due: '2026-12-09' },
        targetIds: ['t1'],
        tags: ['KubeCon', 'SRE']
      }
    })
    expect(cleanForm(filled, [])).toEqual({ ok: true, fields: { name: 'Ben Whitaker', company: 'Stripe' } })
  })

  it('adds a tag once, ignoring case, and no more than five', () => {
    expect(addTag(['a'], ' A ')).toEqual(['a'])
    expect(addTag(['a'], '  ')).toEqual(['a'])
    expect(addTag(['a', 'b', 'c', 'd', 'e'], 'f')).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(addTag([], 'x'.repeat(60))).toEqual(['x'.repeat(40)])
  })

  it('an edit takes off what the form left empty, and keeps the rest of the contact', () => {
    const had = person('Ben', { role: 'SRE', quote: 'old', warmth: 'close', tags: ['x'], rev: 3 })
    const next = withFields(had, { name: 'Ben', company: 'Acme' }, '2026-12-03T00:00:00.000Z')
    expect(next).toEqual({
      id: 'Ben',
      name: 'Ben',
      company: 'Acme',
      addedAt: AT,
      updatedAt: '2026-12-03T00:00:00.000Z',
      rev: 3
    })
    expect(formOf(had)).toMatchObject({ role: 'SRE', warmth: 'close', tags: ['x'], relationship: '', nextDue: '' })
  })
})

// Log an interaction (#525, PRD v2.5 7.2).
describe('the log form', () => {
  const TODAY = '2026-12-03'
  const c = person('Priya', { nextStep: { text: 'Ask about Payments', due: '2026-12-05' } })

  it('starts at today with the contact’s next step, and what happened when it is given', () => {
    expect(logFormOf(c, TODAY)).toEqual({
      kind: '',
      date: TODAY,
      note: '',
      nextStep: 'Ask about Payments',
      nextDue: '2026-12-05'
    })
    expect(logFormOf(person('Lee'), TODAY, 'thanks')).toMatchObject({ kind: 'thanks', nextStep: '', nextDue: '' })
  })

  it('cleans what was typed: a trimmed note, and a cleared next step is null', () => {
    const f = { ...logFormOf(c, TODAY, 'call' as const), note: '  Coffee.  ', nextStep: ' ', nextDue: '' }
    expect(cleanLog(f, TODAY)).toEqual({
      ok: true,
      entry: { kind: 'call', date: TODAY, note: 'Coffee.' },
      nextStep: null
    })
    expect(cleanLog({ ...f, note: '', nextStep: 'Check in', nextDue: '2026-12-09' }, TODAY)).toEqual({
      ok: true,
      entry: { kind: 'call', date: TODAY },
      nextStep: { text: 'Check in', due: '2026-12-09' }
    })
  })

  it.each([
    ['nothing picked', { kind: '' }, 'kind'],
    ['no day', { date: '' }, 'date'],
    ['a day still to come', { date: '2026-12-04' }, 'date'],
    ['a note over 280 characters', { note: 'x'.repeat(281) }, 'note'],
    ['a next step date with no words', { nextStep: '', nextDue: '2026-12-09' }, 'step']
  ])('says what is wrong: %s', (_, bad, problem) => {
    expect(cleanLog({ ...logFormOf(c, TODAY, 'call'), ...bad } as never, TODAY)).toEqual({ ok: false, problem })
  })
})

describe('a contact’s log', () => {
  it('is theirs only, newest first, and by when it was logged on the same day', () => {
    const line = (id: string, contactId: string, date: string, addedAt = AT): Interaction => ({
      id,
      contactId,
      kind: 'messaged',
      date,
      addedAt,
      updatedAt: addedAt
    })
    const lines = [
      line('a', 'p', '2026-09-10'),
      line('b', 'p', '2026-10-02'),
      line('c', 'q', '2026-12-01'),
      line('d', 'p', '2026-10-02', '2026-12-31T00:00:00.000Z')
    ]
    expect(logOf(lines, 'p').map((i) => i.id)).toEqual(['d', 'b', 'a'])
  })
})
