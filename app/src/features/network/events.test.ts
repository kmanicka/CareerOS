import { describe, expect, it } from 'vitest'
import type { Contact, NetworkEvent } from '../../model/types'
import { NETWORK_LIMITS } from '../../runtime/limits'
import { AT } from '../../test/builders'
import { eventWhen } from './copy'
import { cleanEvent, contactMatches, eventFormOf, eventSections, withEventFields } from './events'

// Events and communities (#527, PRD v2.5 7.3): the form's rules, the three lists and the follow-up picker's matches.

const ev = (id: string, over: Partial<NetworkEvent> = {}): NetworkEvent => ({
  id,
  name: `Event ${id}`,
  kind: 'meetup',
  followUp: [],
  addedAt: AT,
  updatedAt: AT,
  ...over
})
const form = (over: Partial<ReturnType<typeof eventFormOf>> = {}) => ({
  ...eventFormOf(),
  name: 'SF Platform meetup',
  date: '2026-12-10',
  ...over
})

describe('cleanEvent', () => {
  it('keeps the fields given, trimmed, and leaves out the empty ones', () => {
    const r = cleanEvent(
      form({ name: '  SF  Platform meetup ', time: '18:30', host: ' hosted by Datadog ', going: 'going' }),
      []
    )
    expect(r).toEqual({
      ok: true,
      fields: {
        name: 'SF Platform meetup',
        kind: 'meetup',
        date: '2026-12-10',
        time: '18:30',
        host: 'hosted by Datadog',
        going: 'going',
        followUp: []
      }
    })
  })

  it('says what is wrong: a name, a day (but for a community), an https link, a last day not before the first', () => {
    const problem = (over: Parameters<typeof form>[0]) => {
      const r = cleanEvent(form(over), [])
      return r.ok ? null : r.problem
    }
    expect(problem({ name: '  ' })).toBe('name')
    expect(problem({ date: '' })).toBe('date')
    expect(problem({ date: '', kind: 'community' })).toBeNull()
    expect(problem({ link: 'alumni.berkeley.edu/events' })).toBe('link')
    expect(problem({ link: 'http://example.com' })).toBe('link')
    expect(problem({ link: 'https://example.com/a b' })).toBe('link')
    expect(problem({ link: 'https://example.com/e' })).toBeNull()
    expect(problem({ until: '2026-12-09' })).toBe('until')
    expect(problem({ until: '2026-12-12' })).toBeNull()
  })

  it('keeps a time and a last day only with a day, and drops a last day that is the first', () => {
    const community = cleanEvent(form({ kind: 'community', date: '', time: '18:00', until: '2026-12-12' }), [])
    expect(community.ok && community.fields).toEqual({ name: 'SF Platform meetup', kind: 'community', followUp: [] })
    const one = cleanEvent(form({ until: '2026-12-10' }), [])
    expect(one.ok && one.fields.until).toBeUndefined()
  })

  it('keeps follow-ups that are contacts, once each, within the most', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `c${i}`)
    const r = cleanEvent(form({ followUp: ['gone', 'c1', 'c1', ...ids] }), ids)
    expect(r.ok && r.fields.followUp).toEqual(
      ['c1', ...ids.filter((x) => x !== 'c1')].slice(0, NETWORK_LIMITS.followUp)
    )
  })

  it('edits keep the id, the day added and rev, and take off what was cleared', () => {
    const had = ev('e1', { date: '2026-12-10', host: 'Datadog', rev: 3 })
    const r = cleanEvent(form(), [])
    expect(r.ok && withEventFields(had, r.fields, 'now')).toEqual({
      id: 'e1',
      addedAt: AT,
      rev: 3,
      name: 'SF Platform meetup',
      kind: 'meetup',
      date: '2026-12-10',
      followUp: [],
      updatedAt: 'now'
    })
  })
})

describe('eventSections', () => {
  it('puts the coming ones by day, the communities by name and the past ones newest first', () => {
    const events = [
      ev('late', { date: '2026-12-16', time: '18:00' }),
      ev('soon', { date: '2026-12-10', time: '18:30' }),
      ev('on', { date: '2026-11-30', until: '2026-12-03' }),
      ev('slack', { kind: 'community', name: 'Rands Slack' }),
      ev('alumni', { kind: 'community', name: 'Lyft alumni' }),
      ev('old', { date: '2026-11-10', until: '2026-11-13' }),
      ev('recent', { date: '2026-11-20' })
    ]
    const s = eventSections(events, '2026-12-03')
    expect(s.coming.map((e) => e.id)).toEqual(['on', 'soon', 'late'])
    expect(s.communities.map((e) => e.id)).toEqual(['alumni', 'slack'])
    expect(s.past.map((e) => e.id)).toEqual(['recent', 'old'])
  })
})

describe('eventWhen', () => {
  it('says the day and time, a span of days, and the year when not this one', () => {
    expect(eventWhen(ev('a', { date: '2026-12-10', time: '18:30' }), '2026-12-03')).toBe('Thu, Dec 10, 6:30 pm')
    expect(eventWhen(ev('a', { date: '2026-11-20' }), '2026-12-03')).toBe('Fri, Nov 20')
    expect(eventWhen(ev('a', { date: '2026-11-10', until: '2026-11-13' }), '2026-12-03')).toBe('Nov 10 to 13')
    expect(eventWhen(ev('a', { date: '2026-11-30', until: '2026-12-02' }), '2026-12-03')).toBe('Nov 30 to Dec 2')
    expect(eventWhen(ev('a', { date: '2027-01-14', time: '09:00' }), '2026-12-03')).toBe('Thu, Jan 14, 2027, 9:00 am')
  })
})

describe('contactMatches', () => {
  const c = (id: string, name: string, company: string): Contact => ({ id, name, company, addedAt: AT, updatedAt: AT })
  const people = [c('1', 'Lena Ortiz', 'Figma'), c('2', 'Hannah Kim', 'Coinbase'), c('3', 'Léo Martin', 'Stripe')]

  it('matches name or company, ignoring case and accents, leaving out those picked', () => {
    expect(contactMatches(people, 'le', []).map((x) => x.id)).toEqual(['1', '3'])
    expect(contactMatches(people, 'coin', []).map((x) => x.id)).toEqual(['2'])
    expect(contactMatches(people, 'le', ['1']).map((x) => x.id)).toEqual(['3'])
    expect(contactMatches(people, '  ', [])).toEqual([])
  })
})
