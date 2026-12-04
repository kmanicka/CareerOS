// The format 4 migration (#510, PRD v2.5 11.2): a store or a file from 2.2 comes up in 2.5 with every confirmed fact,
// the never-sent fields in `private`, everyone searching in the US, and conversations as 2.5 draws them.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { failPuts } from '../test/builders'
import { exportBackup, importBackup } from './backup'
import { migrateStore, pending } from './migrate'
import { STEPS } from './migrations'
import { createRepo } from './repo'
import type { Conversation, Prefs, SchemaDoc } from './types'

const FILE = readFileSync(join(__dirname, '../../fixtures/backups/careeros-2.2.json'), 'utf8')
type File22 = {
  sources: { id: string }[]
  records: { id: string; prov: { review: string } }[]
  targets: { id: string }[]
  direction: unknown
  eligibility: unknown
  prefs: Prefs & { searching: string }
  contacts: { id: string }[]
  careerBreaks: { id: string }[]
  conversations: Conversation[]
}
const file = JSON.parse(FILE) as File22
/** Meta `schema` as 2.2 left it. */
const SCHEMA_3: SchemaDoc = {
  id: 'schema',
  version: 3,
  steps: STEPS.filter((s) => s.to <= 3).map((s) => s.id),
  history: []
}
const CONFIRMED = file.records.filter((r) => r.prov.review === 'confirmed').map((r) => r.id)

/** A store as 2.2 left it: the fixture's data in the layout of schema 3, with every step of then run. */
async function store22() {
  const rt = localRuntime()
  const repo = createRepo(rt.store)
  for (const s of file.sources) await repo.sources.put(s as never)
  for (const r of file.records) await repo.records.put(r as never)
  for (const t of file.targets) await repo.targets.put(t as never)
  await rt.store.put('meta', 'direction', file.direction)
  await rt.store.put('meta', 'eligibility', file.eligibility)
  await rt.store.put('meta', 'prefs', file.prefs)
  for (const c of file.contacts) await rt.store.put('contacts', c.id, c)
  for (const b of file.careerBreaks) await rt.store.put('careerBreaks', b.id, b)
  for (const c of file.conversations) await repo.chats.save(c)
  await rt.store.put<SchemaDoc>('meta', 'schema', SCHEMA_3)
  return { rt, repo, store: rt.store }
}

/** What 2.5 reads, after either way in. */
async function expectMigrated(repo: ReturnType<typeof createRepo>, store: ReturnType<typeof localRuntime>['store']) {
  // Every confirmed fact is kept, still confirmed.
  const records = await repo.records.all()
  expect(records.filter((r) => r.prov.review === 'confirmed').map((r) => r.id)).toEqual(CONFIRMED.sort())
  // The never-sent fields are in `private`, and read back in.
  expect((await repo.contacts.get('contact_sam'))?.note).toBe('Met at the payments meetup. Prefers email.')
  expect((await repo.careerBreaks.all())[0].reason).toBe('Looked after my father after his operation.')
  expect(await store.get('contacts', 'contact_sam')).not.toHaveProperty('note')
  expect(await store.get('careerBreaks', 'break_2019')).not.toHaveProperty('reason')
  expect(await store.get('meta', 'eligibility')).toBeNull()
  expect(await store.get('meta', 'prefs')).not.toHaveProperty('notice')
  expect((await store.list<{ id: string }>('private')).map((d) => d.id).sort()).toEqual([
    'eligibility',
    'note:contact_sam',
    'notice',
    'reason:break_2019'
  ])
  // Searching in the US, with the note waiting; the notice period is read back in.
  expect(await repo.prefs()).toMatchObject({ searching: 'us', usNote: true, notice: '1-month' })
  // The US answer is the work authorization answer now; the UK one is kept under its own key; sponsorship asks again.
  expect((await repo.answers()).map((a) => [a.key, a.answer])).toEqual([
    ['work-authorization:uk', 'yes'],
    ['work-authorization', 'no'],
    ['relocation', 'yes']
  ])
  // Getting started stopped at "Where are you searching?" goes back to the welcome answers of 2.5.
  const start = await repo.chats.get('conv_start')
  expect(start?.messages.map((m) => m.id)).toEqual(['msg_hello'])
  expect(start?.messages[0].blocks.at(-1)).toEqual({
    kind: 'replies',
    options: ['mood-laid-off', 'mood-working', 'mood-new', 'mood-other', 'mood-hard']
  })
  // A mock with a deleted interviewer is the startup CTO's.
  const mock = (await repo.chats.get('conv_acme'))?.messages[0].blocks[0]
  expect(mock).toMatchObject({ kind: 'card', card: { type: 'mock', interviewer: 'startup-cto' } })
}

describe('the format 4 migration (#510)', () => {
  it('backs up a 2.2 store first, then migrates it, and a second run does nothing', async () => {
    const { repo, store } = await store22()
    expect((await pending(store)).map((s) => s.id)).toEqual(['4-us-private', '4-conversations', '4-learning-paths'])
    await migrateStore(repo, store)
    const [backup] = await repo.backups.list()
    expect(backup.schema).toBe(3)
    // The backup holds the data as it was: the note, the reason and the answer about the UK.
    const kept = JSON.parse((await repo.backups.get(backup.id))!) as File22
    expect(kept.prefs).toMatchObject({ searching: 'uk', notice: '1-month' })
    expect(kept.contacts).toEqual(file.contacts)
    expect(kept.eligibility).toEqual(file.eligibility)
    await expectMigrated(repo, store)
    expect(await store.get<SchemaDoc>('meta', 'schema')).toMatchObject({ version: 4 })
    // exportedAt is the time of each export, so leave it out of the comparison (#586).
    const data = async () => ({ ...JSON.parse(await exportBackup(repo)), exportedAt: undefined })
    const before = await data()
    await migrateStore(repo, store)
    expect(await data()).toEqual(before)
  })

  it('resumes a run that stopped partway and ends the same', async () => {
    const { rt, repo, store } = await store22()
    const undo = failPuts(rt, 'careerBreaks')
    await expect(migrateStore(repo, store)).rejects.toThrow('offline')
    undo()
    // The answers moved and were fixed once; the run again must not fix them twice.
    expect(await store.get('private', 'eligibility')).not.toBeNull()
    await migrateStore(repo, store)
    await expectMigrated(repo, store)
  })

  it('migrates a 2.2 backup file on restore, as it does the store', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    expect(await importBackup(repo, FILE)).toEqual({ ok: true })
    await expectMigrated(repo, rt.store)
    // A backup of the result says format 4 and holds the never-sent fields again, as a file always has.
    const out = JSON.parse(await exportBackup(repo)) as File22 & { schema: number }
    expect(out.schema).toBe(4)
    expect(out.prefs).toMatchObject({ searching: 'us', notice: '1-month' })
    expect(out.contacts[0]).toMatchObject({ note: 'Met at the payments meetup. Prefers email.' })
    // Restoring that file again changes nothing.
    const again = localRuntime()
    const repo2 = createRepo(again.store)
    expect(await importBackup(repo2, JSON.stringify(out))).toEqual({ ok: true })
    expect(await repo2.answers()).toEqual(await repo.answers())
    expect(await repo2.contacts.all()).toEqual(await repo.contacts.all())
  })

  it('sets searching to the US without the note for someone who chose it, or never said', async () => {
    for (const searching of ['us', undefined]) {
      const rt = localRuntime()
      const repo = createRepo(rt.store)
      await rt.store.put('meta', 'prefs', { showChecks: false, ...(searching ? { searching } : {}) })
      await rt.store.put('meta', 'eligibility', file.eligibility)
      await rt.store.put('meta', 'schema', SCHEMA_3)
      await migrateStore(repo, rt.store)
      const p = await repo.prefs()
      expect(p.searching).toBe('us')
      expect(p.usNote).toBeUndefined()
      expect((await repo.answers()).map((a) => a.key)).toEqual([
        'work-authorization',
        'work-authorization:us',
        'sponsorship',
        'relocation'
      ])
    }
  })
})

describe('the private collection (PRD v2.5 10.3)', () => {
  it('keeps a contact note and a break reason apart, reads them back, and removes them with their document', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    const c = { id: 'c1', name: 'Sam', company: 'Acme', note: 'Prefers email', addedAt: 'a', updatedAt: 'a' }
    const rev = await repo.contacts.put(c)
    expect(await rt.store.get('contacts', 'c1')).toEqual({ ...c, note: undefined, rev: 1 })
    expect(await rt.store.get('private', 'note:c1')).toEqual({ id: 'note:c1', text: 'Prefers email' })
    expect(await repo.contacts.get('c1')).toEqual({ ...c, rev })
    expect(await repo.contacts.all()).toEqual([{ ...c, rev }])
    // A save without a note takes it out of `private` too.
    const { note: _note, ...plain } = c
    await repo.contacts.put({ ...plain, rev })
    expect(await rt.store.get('private', 'note:c1')).toBeNull()
    await repo.contacts.put({ ...c, rev: 2 })
    await repo.contacts.remove('c1')
    expect(await rt.store.list('private')).toEqual([])
    const b = { id: 'b1', start: '2019', label: 'caring' as const, reason: 'Family', addedAt: 'a', updatedAt: 'a' }
    await repo.careerBreaks.put(b)
    expect(await rt.store.get('careerBreaks', 'b1')).not.toHaveProperty('reason')
    expect(await repo.careerBreaks.get('b1')).toMatchObject({ reason: 'Family' })
  })

  it('reads a note, an answer and a notice period still where 2.2 kept them, until the migration moves them', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await rt.store.put('contacts', 'c1', {
      id: 'c1',
      name: 'Sam',
      company: 'Acme',
      note: 'Inline',
      addedAt: 'a',
      updatedAt: 'a'
    })
    await rt.store.put('meta', 'eligibility', file.eligibility)
    await rt.store.put('meta', 'prefs', { showChecks: false, notice: '2-weeks' })
    expect((await repo.contacts.get('c1'))?.note).toBe('Inline')
    expect(await repo.answers()).toHaveLength(4)
    expect((await repo.prefs()).notice).toBe('2-weeks')
    // A change to the answers is kept in `private`, with the ones read from before.
    await repo.removeAnswer('sponsorship')
    expect((await rt.store.get<{ answers: unknown[] }>('private', 'eligibility'))?.answers).toHaveLength(3)
  })

  it('keeps answers and a notice period in `private`, and Delete everything empties it', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.setAnswer({ key: 'relocation', kind: 'relocation', asked: 'Relocate', answer: 'yes', updatedAt: 'a' })
    await repo.setPrefs({ notice: 'now', theme: 'dark' })
    expect(await rt.store.get('meta', 'eligibility')).toBeNull()
    expect(await rt.store.get('meta', 'prefs')).not.toHaveProperty('notice')
    expect(await repo.prefs()).toMatchObject({ notice: 'now', theme: 'dark' })
    expect(await repo.answers()).toHaveLength(1)
    await repo.contacts.put({ id: 'c1', name: 'Sam', company: 'Acme', note: 'x', addedAt: 'a', updatedAt: 'a' })
    await repo.wipe()
    expect(await rt.store.list('private')).toEqual([])
  })
})
