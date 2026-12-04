// Contacts the person added (docs/specs/model.md): kept in their own collection, wiped and backed up with the rest.
import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { CONTACT_LIMITS } from '../runtime/limits'
import { exportBackup, importBackup } from './backup'
import { createRepo } from './repo'
import type { Contact } from './types'

const PRIYA: Contact = {
  id: 'contact_1',
  name: 'Priya Shah',
  company: 'Acme',
  role: 'platform engineer',
  how: 'Introduced by Sam',
  quote: 'Sam put me in touch with Priya Shah, a platform engineer at Acme.',
  addedAt: '2026-11-28T00:00:00.000Z',
  updatedAt: '2026-11-28T00:00:00.000Z'
}

describe('contacts', () => {
  it('are saved, listed and removed through the repo', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    expect(await repo.contacts.all()).toEqual([{ ...PRIYA, rev: 1 }])
    await repo.contacts.remove(PRIYA.id)
    expect(await repo.contacts.get(PRIYA.id)).toBeNull()
  })

  it('go with everything else on a wipe', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.contacts.put(PRIYA)
    await repo.wipe()
    expect(await rt.store.list('contacts')).toEqual([])
  })

  it('a backup holds them and a restore puts them back; a backup without them restores none', async () => {
    const from = createRepo(localRuntime().store)
    await from.contacts.put(PRIYA)
    const json = await exportBackup(from)
    expect(JSON.parse(json).schema).toBe(4)
    const to = createRepo(localRuntime().store)
    await to.contacts.put({ ...PRIYA, id: 'contact_old' })
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.contacts.all()).toEqual([{ ...PRIYA, rev: 1 }])
    const empty = await exportBackup(createRepo(localRuntime().store))
    expect(JSON.parse(empty).contacts).toBeUndefined()
    await importBackup(to, empty)
    expect(await to.contacts.all()).toEqual([])
  })

  it('a backup with a contact over its limits, or without a company, is refused and changes nothing', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.contacts.put(PRIYA)
    const good = JSON.parse(await exportBackup(repo))
    for (const bad of [
      { ...PRIYA, name: 'x'.repeat(CONTACT_LIMITS.name + 1) },
      { ...PRIYA, company: '' }
    ]) {
      const to = createRepo(localRuntime().store)
      expect(await importBackup(to, JSON.stringify({ ...good, contacts: [bad] }))).toEqual({
        ok: false,
        reason: 'bad-json'
      })
      expect(await to.contacts.all()).toEqual([])
    }
  })
})

describe('a note about the search (#475)', () => {
  const note = {
    id: 'draft_1',
    kind: 'search' as const,
    targetId: '',
    facts: [],
    leftOut: [],
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z'
  }
  it('is kept by a backup with no job when it names its contact; one without its contact is refused', async () => {
    const from = createRepo(localRuntime().store)
    await from.contacts.put(PRIYA)
    await from.drafts.put({ ...note, contactId: PRIYA.id })
    const json = await exportBackup(from)
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.drafts.get('draft_1')).toMatchObject({ kind: 'search', targetId: '', contactId: PRIYA.id })
    const bad = JSON.parse(json)
    delete bad.drafts[0].contactId
    expect(await importBackup(createRepo(localRuntime().store), JSON.stringify(bad))).toMatchObject({ ok: false })
  })
})
