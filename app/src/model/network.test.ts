// The network data (#523, PRD v2.5 7.1 to 7.3, 11.1): a contact's new fields, the interactions log and events, their
// schemas and limits, backups and Delete everything.
import { describe, expect, it } from 'vitest'
import { MAX_EVENTS, MAX_INTERACTIONS, NETWORK_LIMITS } from '../runtime/limits'
import { localRuntime } from '../runtime/local'
import { exportBackup, importBackup } from './backup'
import { FullError } from './errors'
import { logInteraction, putBackContact, removeContact, unlogInteraction } from './network'
import { createRepo } from './repo'
import { ContactSchema, InteractionSchema, NetworkEventSchema } from './schemas'
import type { Contact, Interaction, NetworkEvent } from './types'

const AT = '2026-12-03T10:00:00.000Z'
const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Stripe',
  role: 'Staff Engineer',
  how: 'Worked together',
  note: 'Prefers email to LinkedIn messages.',
  relationship: 'former-colleague',
  warmth: 'know-well',
  lastContact: '2026-10-02',
  nextStep: { text: 'Ask about the Payments role', due: '2026-12-05' },
  targetIds: ['target_payments'],
  tags: ['payments', 'ex-Lyft'],
  addedAt: AT,
  updatedAt: AT
}
const COFFEE: Interaction = {
  id: 'interaction_1',
  contactId: PRIYA.id,
  kind: 'call',
  date: '2026-10-02',
  note: 'Coffee near the Stripe office.',
  addedAt: AT,
  updatedAt: AT
}
const MIXER: NetworkEvent = {
  id: 'event_1',
  name: 'Berkeley EECS alumni mixer',
  kind: 'alumni',
  link: 'https://example.edu/alumni/mixer',
  date: '2026-11-20',
  time: '18:30',
  host: 'at Soda Hall',
  going: 'went',
  followUp: [PRIYA.id],
  addedAt: AT,
  updatedAt: AT
}
const line = (n: number): Interaction => ({ ...COFFEE, id: `interaction_${n}` })
const event = (n: number): NetworkEvent => ({ ...MIXER, id: `event_${n}` })

describe('a contact’s network fields', () => {
  it('are all optional: a contact from before 2.5 still fits, and one with every field does', () => {
    const { relationship: _r, warmth: _w, lastContact: _l, nextStep: _n, targetIds: _t, tags: _g, ...old } = PRIYA
    void [_r, _w, _l, _n, _t, _g]
    expect(ContactSchema.parse(old)).toEqual(old)
    expect(ContactSchema.parse(PRIYA)).toEqual(PRIYA)
    expect(ContactSchema.parse({ ...PRIYA, nextStep: { text: 'Send the case studies' } }).nextStep?.due).toBeUndefined()
  })

  it.each([
    ['an unknown relationship', { relationship: 'friend' }],
    ['an unknown warmth', { warmth: 'warm' }],
    ['a last contact that isn’t a day', { lastContact: 'Oct 2' }],
    ['an empty next step', { nextStep: { text: '' } }],
    ['a next step over its limit', { nextStep: { text: 'x'.repeat(NETWORK_LIMITS.nextStep + 1) } }],
    ['a next step due on a day that isn’t one', { nextStep: { text: 'Call', due: 'Saturday' } }],
    ['six tags', { tags: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    ['an empty tag', { tags: [''] }],
    ['a tag over its limit', { tags: ['x'.repeat(NETWORK_LIMITS.tag + 1)] }],
    ['too many linked jobs', { targetIds: Array.from({ length: NETWORK_LIMITS.linkedJobs + 1 }, (_, i) => `t${i}`) }]
  ])('refuses %s', (_, bad) => {
    expect(ContactSchema.safeParse({ ...PRIYA, ...bad }).success).toBe(false)
  })

  it('are kept with the contact, while its note stays in private', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.contacts.put(PRIYA)
    expect(await repo.contacts.get(PRIYA.id)).toEqual({ ...PRIYA, rev: 1 })
    const stored = await rt.store.get<Contact>('contacts', PRIYA.id)
    expect(stored).toMatchObject({ warmth: 'know-well', tags: ['payments', 'ex-Lyft'] })
    expect(stored?.note).toBeUndefined()
  })
})

describe('the interaction schema', () => {
  it('takes a log line with or without a note', () => {
    expect(InteractionSchema.parse(COFFEE)).toEqual(COFFEE)
    const { note: _n, ...bare } = COFFEE
    void _n
    expect(InteractionSchema.parse(bare)).toEqual(bare)
  })

  it.each([
    ['no contact', { contactId: '' }],
    ['an unknown kind', { kind: 'lunch' }],
    ['a date that isn’t a day', { date: '2026-10-02T09:00' }],
    ['a note over 280 characters', { note: 'x'.repeat(NETWORK_LIMITS.interactionNote + 1) }]
  ])('refuses %s', (_, bad) => {
    expect(InteractionSchema.safeParse({ ...COFFEE, ...bad }).success).toBe(false)
  })
})

describe('the event schema', () => {
  it('takes an event, a community with no date, and one over several days', () => {
    expect(NetworkEventSchema.parse(MIXER)).toEqual(MIXER)
    const community: NetworkEvent = {
      id: 'e2',
      name: 'Rands Leadership Slack',
      kind: 'community',
      followUp: [],
      addedAt: AT,
      updatedAt: AT
    }
    expect(NetworkEventSchema.parse(community)).toEqual(community)
    expect(NetworkEventSchema.safeParse({ ...MIXER, date: '2026-11-10', until: '2026-11-13' }).success).toBe(true)
  })

  it.each([
    ['no name', { name: '' }],
    ['a name over its limit', { name: 'x'.repeat(NETWORK_LIMITS.eventName + 1) }],
    ['an unknown kind', { kind: 'party' }],
    ['a link that isn’t https', { link: 'http://example.com' }],
    ['a link that isn’t a link', { link: 'stripe sessions' }],
    ['a time that isn’t HH:MM', { time: '6pm' }],
    ['an unknown going', { going: 'skipped' }],
    ['a last day before the first', { date: '2026-11-13', until: '2026-11-10' }],
    ['a last day with no first', { date: undefined, until: '2026-11-13' }],
    [
      'too many people to follow up with',
      { followUp: Array.from({ length: NETWORK_LIMITS.followUp + 1 }, (_, i) => `c${i}`) }
    ]
  ])('refuses %s', (_, bad) => {
    expect(NetworkEventSchema.safeParse({ ...MIXER, ...bad }).success).toBe(false)
  })
})

describe('the interactions and events collections', () => {
  it('keep their documents with a rev, and refuse a new one past the most', async () => {
    const repo = createRepo(localRuntime().store)
    for (let n = 0; n < MAX_INTERACTIONS; n++) await repo.interactions.put(line(n))
    for (let n = 0; n < MAX_EVENTS; n++) await repo.events.put(event(n))
    expect(await repo.interactions.get('interaction_0')).toEqual({ ...line(0), rev: 1 })
    await expect(repo.interactions.put(line(MAX_INTERACTIONS))).rejects.toBeInstanceOf(FullError)
    await expect(repo.events.put(event(MAX_EVENTS))).rejects.toBeInstanceOf(FullError)
    // Editing one already kept is not new; removing one makes room.
    expect(await repo.interactions.put({ ...line(0), kind: 'replied', rev: 1 })).toBe(2)
    await repo.interactions.remove('interaction_0')
    expect(await repo.interactions.put(line(MAX_INTERACTIONS))).toBe(1)
    await repo.events.remove('event_0')
    expect(await repo.events.put(event(MAX_EVENTS))).toBe(1)
  })

  it('count what another window saved before this one’s first new document', async () => {
    const rt = localRuntime()
    const other = createRepo(rt.store)
    for (let n = 0; n < MAX_EVENTS; n++) await other.events.put(event(n))
    await expect(createRepo(rt.store).events.put(event(MAX_EVENTS))).rejects.toBeInstanceOf(FullError)
  })

  it('a backup holds them, a restore puts them back, one without them restores none, and wipe removes them', async () => {
    const from = createRepo(localRuntime().store)
    await from.contacts.put(PRIYA)
    await from.interactions.put(COFFEE)
    await from.events.put(MIXER)
    const json = await exportBackup(from)
    expect(JSON.parse(json)).toMatchObject({
      schema: 4,
      contacts: [{ id: PRIYA.id, warmth: 'know-well', note: PRIYA.note }],
      interactions: [{ id: COFFEE.id }],
      events: [{ id: MIXER.id }]
    })
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.contacts.get(PRIYA.id)).toEqual({ ...PRIYA, rev: 1 })
    expect(await to.interactions.all()).toEqual([{ ...COFFEE, rev: 1 }])
    expect(await to.events.all()).toEqual([{ ...MIXER, rev: 1 }])
    const empty = await exportBackup(createRepo(localRuntime().store))
    expect(JSON.parse(empty)).not.toHaveProperty('interactions')
    await importBackup(to, empty)
    expect(await to.interactions.all()).toEqual([])
    expect(await to.events.all()).toEqual([])
    await from.wipe()
    expect(await from.interactions.all()).toEqual([])
    expect(await from.events.all()).toEqual([])
    // After a wipe the count starts again from none.
    for (let n = 0; n < MAX_EVENTS; n++) await from.events.put(event(n))
    expect((await from.events.all()).length).toBe(MAX_EVENTS)
  })

  it('a backup holding a line or an event that doesn’t fit is bad-json, and nothing changes', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.interactions.put(COFFEE)
    await repo.events.put(MIXER)
    const good = JSON.parse(await exportBackup(repo))
    for (const bad of [
      { ...good, interactions: [{ ...COFFEE, kind: 'lunch' }] },
      { ...good, events: [{ ...MIXER, link: 'javascript:alert(1)' }] },
      { ...good, interactions: Array.from({ length: MAX_INTERACTIONS + 1 }, (_, n) => line(n)) }
    ]) {
      expect(await importBackup(repo, JSON.stringify(bad))).toEqual({ ok: false, reason: 'bad-json' })
      expect(await repo.interactions.all()).toEqual([{ ...COFFEE, rev: 1 }])
      expect(await repo.events.all()).toEqual([{ ...MIXER, rev: 1 }])
    }
  })
})

// The owner's decision (#524): removing a contact takes its log lines and its place on events with it; Undo puts all
// of it back.
describe('removing a contact', () => {
  const LEE: Contact = { id: 'contact_lee', name: 'Lee Wong', company: 'Globex', addedAt: AT, updatedAt: AT }
  async function seeded() {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    await repo.contacts.put(LEE)
    await repo.interactions.put(COFFEE)
    await repo.interactions.put({ ...line(2), kind: 'messaged' })
    await repo.interactions.put({ ...line(3), contactId: LEE.id })
    await repo.events.put({ ...MIXER, followUp: [LEE.id, PRIYA.id] })
    await repo.events.put({ ...event(2), followUp: [LEE.id] })
    return repo
  }

  it('removes its interactions and its id from every follow-up list, and leaves everyone else as they were', async () => {
    const repo = await seeded()
    const gone = await removeContact(repo, PRIYA.id)
    expect(gone?.contact).toMatchObject({ name: 'Priya Shah', note: PRIYA.note })
    expect(gone?.interactions.map((i) => i.id).sort()).toEqual(['interaction_1', 'interaction_2'])
    expect(gone?.events).toEqual([{ id: MIXER.id, followUp: [LEE.id, PRIYA.id] }])
    expect(await repo.contacts.get(PRIYA.id)).toBeFalsy()
    expect((await repo.interactions.all()).map((i) => i.id)).toEqual(['interaction_3'])
    expect((await repo.events.get(MIXER.id))?.followUp).toEqual([LEE.id])
    expect((await repo.events.get('event_2'))?.followUp).toEqual([LEE.id])
    expect(await removeContact(repo, 'contact_none')).toBeNull()
  })

  it('takes the log lines’ private notes with them, and Undo puts the notes back', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.contacts.put(PRIYA)
    await repo.interactions.put(COFFEE)
    const gone = (await removeContact(repo, PRIYA.id))!
    expect(gone.interactions).toEqual([{ ...COFFEE, rev: 1 }])
    const notes = (await rt.store.list<{ notes?: Record<string, string> }>('private')).map((d) => d.notes ?? {})
    expect(notes.some((n) => COFFEE.id in n)).toBe(false)
    await putBackContact(repo, gone)
    expect(await repo.interactions.get(COFFEE.id)).toMatchObject({ note: COFFEE.note })
  })

  it('Undo puts back the contact with its note, its log lines, and its place in each list', async () => {
    const repo = await seeded()
    const gone = (await removeContact(repo, PRIYA.id))!
    // Someone added to the list meanwhile stays, after the contact put back where it was.
    const mixer = (await repo.events.get(MIXER.id))!
    await repo.events.put({ ...mixer, followUp: [LEE.id, 'contact_new'] })
    await putBackContact(repo, gone)
    expect(await repo.contacts.get(PRIYA.id)).toMatchObject({ ...PRIYA, rev: 1 })
    expect((await repo.interactions.all()).map((i) => i.id).sort()).toEqual([
      'interaction_1',
      'interaction_2',
      'interaction_3'
    ])
    expect((await repo.events.get(MIXER.id))?.followUp).toEqual([LEE.id, PRIYA.id, 'contact_new'])
  })

  it('Undo leaves an event removed meanwhile removed', async () => {
    const repo = await seeded()
    const gone = (await removeContact(repo, PRIYA.id))!
    await repo.events.remove(MIXER.id)
    await putBackContact(repo, gone)
    expect(await repo.events.get(MIXER.id)).toBeFalsy()
    expect(await repo.contacts.get(PRIYA.id)).toBeTruthy()
  })
})

// An interaction's note is private (the owner's decision, #525): kept in `private`, never on the line itself.
describe('a log line’s note', () => {
  it('is kept in private, in a few bucket documents, and read back in', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.interactions.put(COFFEE)
    expect(await rt.store.get<Interaction>('interactions', COFFEE.id)).not.toHaveProperty('note')
    const kept = await rt.store.list<{ id: string; notes?: Record<string, string> }>('private')
    expect(kept).toHaveLength(1)
    expect(kept[0].id).toMatch(/^log:\d$/)
    expect(kept[0].notes).toEqual({ [COFFEE.id]: COFFEE.note })
    expect(await repo.interactions.get(COFFEE.id)).toEqual({ ...COFFEE, rev: 1 })
    expect(await repo.interactions.all()).toEqual([{ ...COFFEE, rev: 1 }])
    // Saving it without a note takes the note away; removing a line takes its note.
    const { note: _n, ...bare } = COFFEE
    void _n
    await repo.interactions.put({ ...bare, rev: 1 })
    expect(await repo.interactions.get(COFFEE.id)).not.toHaveProperty('note')
    await repo.interactions.put({ ...COFFEE, rev: 2 })
    await repo.interactions.remove(COFFEE.id)
    const after = await rt.store.list<{ notes?: Record<string, string> }>('private')
    expect(after.every((d) => !d.notes || !(COFFEE.id in d.notes))).toBe(true)
  })

  it('keeps one read of private under the list limit with every contact note and every log note', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    for (let n = 0; n < MAX_INTERACTIONS; n++) await repo.interactions.put(line(n))
    expect((await rt.store.list('private')).length).toBeLessThanOrEqual(8)
    expect((await repo.interactions.all()).every((i) => i.note === COFFEE.note)).toBe(true)
  })

  it('is in a backup, and a restore keeps it in private', async () => {
    const from = createRepo(localRuntime().store)
    await from.contacts.put(PRIYA)
    await from.interactions.put(COFFEE)
    const json = await exportBackup(from)
    expect(JSON.parse(json).interactions).toEqual([{ ...COFFEE, rev: 1 }])
    const rt = localRuntime()
    expect(await importBackup(createRepo(rt.store), json)).toEqual({ ok: true })
    expect(await rt.store.get<Interaction>('interactions', COFFEE.id)).not.toHaveProperty('note')
    expect(await createRepo(rt.store).interactions.get(COFFEE.id)).toMatchObject({ note: COFFEE.note })
  })
})

describe('logging an interaction', () => {
  const at = (repo: ReturnType<typeof createRepo>) => repo.contacts.get(PRIYA.id)

  it('adds the line, moves Last contact to its day, and sets or keeps the next step', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    const c = (await at(repo))!
    const done = await logInteraction(repo, c, { kind: 'messaged', date: '2026-12-03', note: 'About Payments.' })
    expect(done.was).toBe(c)
    expect(await repo.interactions.get(done.line.id)).toMatchObject({
      contactId: PRIYA.id,
      kind: 'messaged',
      date: '2026-12-03',
      note: 'About Payments.'
    })
    expect(await at(repo)).toMatchObject({ lastContact: '2026-12-03', nextStep: PRIYA.nextStep })
    // An older day leaves Last contact where it is; a next step given replaces it, and null clears it.
    await logInteraction(repo, (await at(repo))!, { kind: 'call', date: '2026-11-01' }, { text: 'Check in' })
    expect(await at(repo)).toMatchObject({ lastContact: '2026-12-03', nextStep: { text: 'Check in' } })
    await logInteraction(repo, (await at(repo))!, { kind: 'replied', date: '2026-12-03' }, null)
    expect(await at(repo)).not.toHaveProperty('nextStep')
  })

  it('takes the line back when the contact can’t be saved', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    const stale = (await at(repo))!
    await repo.contacts.put({ ...stale, warmth: 'close' })
    await expect(logInteraction(repo, stale, { kind: 'call', date: '2026-12-03' })).rejects.toThrow()
    expect(await repo.interactions.all()).toEqual([])
  })

  it('Undo takes the line back and gives the contact its Last contact and next step as they were', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    const done = await logInteraction(repo, (await at(repo))!, { kind: 'call', date: '2026-12-03' }, null)
    // A change made meanwhile is kept.
    await repo.contacts.put({ ...(await at(repo))!, warmth: 'close' })
    await unlogInteraction(repo, done)
    expect(await repo.interactions.all()).toEqual([])
    expect(await at(repo)).toMatchObject({ lastContact: '2026-10-02', nextStep: PRIYA.nextStep, warmth: 'close' })
    // A contact removed meanwhile stays removed.
    const again = await logInteraction(repo, (await at(repo))!, { kind: 'call', date: '2026-12-03' })
    await repo.contacts.remove(PRIYA.id)
    await unlogInteraction(repo, again)
    expect(await at(repo)).toBeFalsy()
  })
})
