import { describe, expect, it } from 'vitest'
import type { Contact, Interaction, NetworkEvent } from '../model/types'
import { AT, aTarget } from '../test/builders'
import { weekSeen, weekSteps, type WeekInput } from './week'

// This week (PRD v2.5 7.5, #526): the steps code picks, one per contact, and what Claude is given about them.

const TODAY = '2026-12-03'
const person = (id: string, over: Partial<Contact> = {}): Contact => ({
  id,
  name: `Name ${id}`,
  company: 'Initech',
  addedAt: '2026-11-20T00:00:00.000Z',
  updatedAt: AT,
  ...over
})
let n = 0
const line = (contactId: string, kind: Interaction['kind'], date: string): Interaction => ({
  id: `i${++n}`,
  contactId,
  kind,
  date,
  addedAt: `${date}T10:00:00.000Z`,
  updatedAt: AT
})
const week = (over: Partial<WeekInput>) =>
  weekSteps({ contacts: [], interactions: [], targets: [], events: [], spellings: [], today: TODAY, ...over })
const kinds = (over: Partial<WeekInput>) => week(over).map((s) => s.key)

describe('This week’s steps', () => {
  it('asks a close or know-well contact for a referral to a job still to apply for at their company', () => {
    const job = aTarget({ id: 't1', company: 'Stripe, Inc.' })
    const steps = week({
      contacts: [
        person('c1', { company: 'Stripe', warmth: 'know-well' }),
        person('c2', { company: 'Stripe', warmth: 'met-once' })
      ],
      targets: [job, aTarget({ id: 't2', company: 'Stripe', status: 'Applied' })]
    })
    expect(steps).toEqual([{ key: 'referral:c1:t1', kind: 'referral', contactId: 'c1', targetId: 't1' }])
  })

  it('asks each contact about one job only, the closest contact first, and waits for a check-back day', () => {
    const contacts = [
      person('c1', { company: 'Stripe', warmth: 'know-well' }),
      person('c2', { company: 'Stripe', warmth: 'close' })
    ]
    const targets = [
      aTarget({ id: 't1', company: 'Stripe', addedAt: '2026-11-25T00:00:00.000Z' }),
      aTarget({ id: 't2', company: 'Stripe', addedAt: '2026-11-21T00:00:00.000Z' }),
      aTarget({ id: 't3', company: 'Stripe', addedAt: '2026-11-22T00:00:00.000Z' })
    ]
    expect(kinds({ contacts, targets })).toEqual(['referral:c2:t1', 'referral:c1:t3'])
    // A job the person set a day to check back on waits until that day.
    targets[0] = { ...targets[0], dueOn: '2026-12-07' }
    expect(kinds({ contacts, targets })).toEqual(['referral:c2:t3', 'referral:c1:t2'])
  })

  it('does not ask again someone already messaged since the job was saved', () => {
    const contacts = [person('c1', { company: 'Stripe', warmth: 'close', lastContact: '2026-12-01' })]
    const targets = [aTarget({ id: 't1', company: 'Stripe', addedAt: '2026-11-25T00:00:00.000Z' })]
    expect(kinds({ contacts, targets, interactions: [line('c1', 'messaged', '2026-12-01')] })).toEqual([])
  })

  it('follows up a message with no reply after 7 days, and a next step whose day passed', () => {
    const contacts = [
      person('c1'),
      person('c2'),
      person('c3', { nextStep: { text: 'Send the deck', due: '2026-12-01' } })
    ]
    const steps = week({
      contacts,
      interactions: [
        line('c1', 'messaged', '2026-11-19'),
        line('c2', 'messaged', '2026-11-19'),
        line('c2', 'replied', '2026-11-20')
      ]
    })
    expect(steps).toEqual([
      { key: 'follow-up:c1', kind: 'follow-up', contactId: 'c1', basis: 'messaged', day: '2026-11-19' },
      { key: 'follow-up:c3', kind: 'follow-up', contactId: 'c3', basis: 'step', day: '2026-12-01' }
    ])
    // Not before 7 days.
    expect(kinds({ contacts: [person('c1')], interactions: [line('c1', 'messaged', '2026-11-30')] })).toEqual([])
  })

  it('thanks someone for an intro or referral with no thank-you logged, before anything else with them', () => {
    const contacts = [person('c1'), person('c2')]
    const steps = week({
      contacts,
      interactions: [
        line('c1', 'messaged', '2026-11-10'),
        line('c1', 'intro', '2026-11-24'),
        line('c2', 'referral', '2026-11-20'),
        line('c2', 'thanks', '2026-11-21')
      ]
    })
    expect(steps).toEqual([{ key: 'thank:c1', kind: 'thank', contactId: 'c1', basis: 'intro', day: '2026-11-24' }])
  })

  it('reconnects with a warm contact after 60 days, unless a referral ask is theirs this week', () => {
    const contacts = [
      person('c1', { warmth: 'close', lastContact: '2026-08-30' }),
      person('c2', { warmth: 'know-well', lastContact: '2026-11-01' }),
      person('c3', { warmth: 'met-once', lastContact: '2026-01-01' }),
      person('c4', { warmth: 'close', lastContact: '2026-08-30', company: 'Stripe' })
    ]
    const steps = week({ contacts, targets: [aTarget({ id: 't1', company: 'Stripe' })] })
    expect(steps.map((s) => s.key)).toEqual(['reconnect:c1', 'referral:c4:t1'])
    expect(steps[0].day).toBe('2026-08-30')
  })

  it('suggests an event in the next two weeks hosted by a saved job’s company, until the person is going', () => {
    const event = (over: Partial<NetworkEvent>): NetworkEvent => ({
      id: 'e1',
      name: 'Platform meetup',
      kind: 'meetup',
      date: '2026-12-10',
      host: 'Hosted by Datadog',
      followUp: [],
      addedAt: AT,
      updatedAt: AT,
      ...over
    })
    const targets = [aTarget({ id: 't1', company: 'Datadog' })]
    expect(week({ targets, events: [event({})] })).toEqual([
      { key: 'event:e1', kind: 'event', eventId: 'e1', targetId: 't1', day: '2026-12-10' }
    ])
    expect(kinds({ targets, events: [event({ going: 'going' })] })).toEqual([])
    expect(kinds({ targets, events: [event({ date: '2027-01-10' })] })).toEqual([])
    expect(kinds({ targets, events: [event({ host: 'Hosted by Initech' })] })).toEqual([])
  })

  it('follows up with the people listed after an event in the last two weeks, until something is logged with them', () => {
    const mixer: NetworkEvent = {
      id: 'e2',
      name: 'Alumni mixer',
      kind: 'alumni',
      date: '2026-11-20',
      going: 'went',
      followUp: ['c1'],
      addedAt: AT,
      updatedAt: AT
    }
    const contacts = [person('c1'), person('c2')]
    expect(week({ contacts, events: [mixer] })).toEqual([
      { key: 'follow-up:c1', kind: 'follow-up', contactId: 'c1', eventId: 'e2', basis: 'event', day: '2026-11-20' }
    ])
    // Something logged with them since the event began, an event still on, or one over more than two weeks ago: none.
    expect(kinds({ contacts, events: [mixer], interactions: [line('c1', 'call', '2026-11-20')] })).toEqual([])
    expect(kinds({ contacts, events: [{ ...mixer, until: '2026-12-04' }] })).toEqual([])
    expect(kinds({ contacts, events: [{ ...mixer, date: '2026-11-10' }] })).toEqual([])
    // Claude is given the basis, never the event's name.
    expect(JSON.stringify(weekSeen(week({ contacts, events: [mixer] }), contacts, TODAY))).not.toContain('mixer')
  })

  it('orders by the day each rests on, oldest first, and picks at most eight', () => {
    const contacts = Array.from({ length: 10 }, (_, i) => person(`c${i}`))
    const interactions = contacts.map((c, i) => line(c.id, 'messaged', `2026-11-${String(20 - i).padStart(2, '0')}`))
    const steps = week({ contacts, interactions })
    expect(steps).toHaveLength(8)
    expect(steps[0].key).toBe('follow-up:c9')
  })
})

describe('what Claude is given about the steps (D8)', () => {
  it('is ids, kinds, relationship, warmth and days only: never a name, company, role, tag or note', () => {
    const c = person('c1', {
      name: 'Priya Shah',
      company: 'Stripe',
      role: 'Staff Engineer',
      tags: ['payments'],
      note: 'Owes me a coffee',
      how: 'Worked together',
      relationship: 'former-colleague',
      warmth: 'know-well',
      lastContact: '2026-08-30',
      nextStep: { text: 'Ask about Payments', due: '2026-12-01' }
    })
    const steps = week({ contacts: [c], interactions: [line('c1', 'intro', '2026-11-24')] })
    const seen = weekSeen(steps, [c], TODAY)
    expect(seen).toEqual([
      {
        key: 'thank:c1',
        kind: 'thank',
        basis: 'intro',
        daysAgo: 9,
        relationship: 'former-colleague',
        warmth: 'know-well',
        lastContactDaysAgo: 95
      }
    ])
    expect(JSON.stringify(seen)).not.toMatch(/Priya|Shah|Stripe|Staff|payments|coffee|Worked|Payments/)
  })
})
