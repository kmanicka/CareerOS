import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { PAGE_BYTES } from '../runtime/limits'
import { countPuts, failPuts } from '../test/builders'
import { exportBackup, importBackup } from './backup'
import { migrateStore, pending } from './migrate'
import { STEPS, type Step } from './migrations'
import { createRepo, splitText } from './repo'
import { SCHEMA_VERSION, type Rec, type SchemaDoc } from './types'

const T = '2026-01-01T00:00:00.000Z'
const skill = (id: string): Extract<Rec, { kind: 'skill' }> => ({
  id,
  kind: 'skill',
  name: 'SQL',
  updatedAt: T,
  prov: { sourceId: 's1', quote: 'SQL', review: 'unreviewed' }
})

/** A store as 1.x left it: data and no schema document. */
async function v1() {
  const rt = localRuntime()
  const repo = createRepo(rt.store)
  await repo.sources.put({ id: 's1', kind: 'typed', name: 'Notes', text: 'SQL', addedAt: T })
  await repo.records.put(skill('k1'))
  await repo.records.put(skill('k2'))
  return { rt, repo, store: rt.store }
}

/** A step that renames a skill, idempotently, and counts how often it saw a document. */
function renaming(id: string, to: number) {
  const seen = { n: 0 }
  const step: Step = {
    id,
    to,
    doc(collection, stored) {
      if (collection !== 'records') return null
      seen.n++
      const r = stored as Rec
      return r.kind === 'skill' && r.name === 'SQL' ? { ...r, name: 'SQL (databases)' } : null
    }
  }
  return { step, seen }
}

/** The ids of the steps that ship, which every test list starts with. */
const SHIPPED = STEPS.map((s) => s.id)
const schemaOf = (store: ReturnType<typeof localRuntime>['store']) => store.get<SchemaDoc>('meta', 'schema')

describe('steps', () => {
  it('are in order, with unique ids, ending at SCHEMA_VERSION', () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length)
    expect(STEPS.map((s) => s.to)).toEqual(STEPS.map((s) => s.to).sort((a, b) => a - b))
    expect(STEPS.at(-1)?.to).toBe(SCHEMA_VERSION)
  })
})

describe('migrateStore', () => {
  it('gives an empty store version 2 at once, with no backup', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    expect(await pending(rt.store)).toEqual([])
    await migrateStore(repo, rt.store)
    expect(await schemaOf(rt.store)).toEqual({ id: 'schema', version: 4, steps: SHIPPED, history: [] })
    expect(await repo.backups.list()).toEqual([])
    expect(await pending(rt.store)).toEqual([])
  })

  it('backs up a schema 1 store, then runs each step once, and a second run does nothing', async () => {
    const { rt, repo, store } = await v1()
    const before = await exportBackup(repo, 1)
    const { step, seen } = renaming('3-rename', 3)
    const steps = [...STEPS, step]
    expect((await pending(store, steps)).map((s) => s.id)).toEqual([...SHIPPED, '3-rename'])
    const progress: [number, number][] = []
    await migrateStore(repo, store, (d, t) => progress.push([d, t]), steps)
    expect(progress).toEqual(steps.map((_, i) => [i, steps.length]).concat([[steps.length, steps.length]]))
    const [backup] = await repo.backups.list()
    expect(backup).toMatchObject({ schema: 1, pages: 1 })
    expect({ ...JSON.parse((await repo.backups.get(backup.id))!), exportedAt: 0 }).toEqual({
      ...JSON.parse(before),
      exportedAt: 0
    })
    expect(seen.n).toBe(2)
    expect((await repo.records.all()).map((r) => r.kind === 'skill' && r.name)).toEqual([
      'SQL (databases)',
      'SQL (databases)'
    ])
    const doc = await schemaOf(store)
    expect(doc).toMatchObject({ version: 3, steps: [...SHIPPED, '3-rename'] })
    expect(doc?.history.map((h) => h.step)).toEqual([...SHIPPED, '3-rename'])

    const puts = countPuts(rt)
    await migrateStore(repo, store, undefined, steps)
    expect(puts.n).toBe(0)
    expect(seen.n).toBe(2)
    expect(await repo.backups.list()).toHaveLength(1)
    expect(await pending(store, steps)).toEqual([])
  })

  it('writes only the documents a step changes', async () => {
    const { rt, repo, store } = await v1()
    await repo.records.put({ ...(await repo.records.get('k2'))!, name: 'Python' } as Rec)
    const { step } = renaming('3-rename', 3)
    await migrateStore(repo, store, undefined, [{ id: '2-schema', to: 2 }])
    const puts = countPuts(rt)
    await migrateStore(repo, store, undefined, [{ id: '2-schema', to: 2 }, step])
    // the backup's page and head, the one changed record, and the schema document
    expect(puts.n).toBe(4)
  })

  it('leaves earlier steps recorded when a step fails, and the next run resumes at that step', async () => {
    const { repo, store } = await v1()
    const first = renaming('3-rename', 3)
    let broken = true
    const failing: Step = {
      id: '3-after',
      to: 3,
      async after(r) {
        if (broken) throw new Error('store down')
        await r.meta.put('note', { id: 'note' })
      }
    }
    const last = renaming('4-again', 4)
    const steps = [...STEPS, first.step, failing, last.step]
    await expect(migrateStore(repo, store, undefined, steps)).rejects.toThrow('store down')
    // 3-rename ran, but schema 3 is not complete until 3-after has run too.
    expect(await schemaOf(store)).toMatchObject({ version: 2, steps: [...SHIPPED, '3-rename'] })
    expect(last.seen.n).toBe(0)

    broken = false
    await migrateStore(repo, store, undefined, steps)
    expect(first.seen.n).toBe(2)
    expect(last.seen.n).toBe(2)
    expect(await repo.meta.get('note')).toEqual({ id: 'note', rev: 1 })
    expect(await schemaOf(store)).toMatchObject({ version: 4, steps: [...SHIPPED, '3-rename', '3-after', '4-again'] })
    // a backup before each run, of the data as it was then
    expect((await repo.backups.list()).map((b) => b.schema).sort()).toEqual([1, 2])
  })

  it('changes nothing when the backup fails', async () => {
    const { rt, repo, store } = await v1()
    const { step, seen } = renaming('3-rename', 3)
    const undo = failPuts(rt, 'backupPages')
    await expect(migrateStore(repo, store, undefined, [...STEPS, step])).rejects.toThrow('offline')
    undo()
    expect(seen.n).toBe(0)
    expect(await schemaOf(store)).toBeNull()
    expect(await repo.backups.list()).toEqual([])
    expect((await repo.records.all()).map((r) => r.kind === 'skill' && r.name)).toEqual(['SQL', 'SQL'])
    expect(await pending(store, [...STEPS, step])).toHaveLength(STEPS.length + 1)
  })

  it('ends in the same state when two tabs run it at once', async () => {
    const { repo, store } = await v1()
    const other = createRepo(store)
    const steps = [...STEPS, renaming('3-rename', 3).step]
    await Promise.all([migrateStore(repo, store, undefined, steps), migrateStore(other, store, undefined, steps)])
    expect(await pending(store, steps)).toEqual([])
    expect((await repo.records.all()).map((r) => r.kind === 'skill' && r.name)).toEqual([
      'SQL (databases)',
      'SQL (databases)'
    ])
  })

  it('a restored pre-migration backup is migrated again on the way in', async () => {
    const { repo, store } = await v1()
    await migrateStore(repo, store)
    const [backup] = await repo.backups.list()
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, (await repo.backups.get(backup.id))!)).toEqual({ ok: true })
    expect(await b.records.all()).toEqual(await repo.records.all())
    expect(await b.meta.get('schema')).toMatchObject({ version: 4, steps: SHIPPED })
  })
})

describe('backups in the account', () => {
  it('saves a backup over 256 KiB in pages and reads it back whole', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    // Quotes, accents and emoji make the stored JSON of a page bigger than its text.
    const text = 'Jordan "JR" Rivera led Zürich billing 🚀 '.repeat(12_000)
    const json = JSON.stringify({ app: 'careeros', schema: 1, text })
    expect(new TextEncoder().encode(json).length).toBeGreaterThan(256 * 1024)
    const head = await repo.backups.save(json)
    expect(head.pages).toBeGreaterThan(1)
    for (let n = 0; n < head.pages; n++) {
      const page = await rt.store.get('backupPages', `${head.id}:${n}`)
      expect(new TextEncoder().encode(JSON.stringify(page)).length).toBeLessThan(256 * 1024)
    }
    expect(await repo.backups.get(head.id)).toBe(json)
    expect(await repo.backups.get('nope')).toBeNull()
  })

  it('splits text into pieces whose JSON fits a page, never inside a surrogate pair', () => {
    const text = '"\\é🚀'.repeat(60_000)
    const pieces = splitText(text)
    expect(pieces.join('')).toBe(text)
    for (const p of pieces) {
      expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThanOrEqual(PAGE_BYTES)
      expect(() => encodeURIComponent(p)).not.toThrow() // throws on a lone surrogate
    }
  })

  it('keeps the latest two, newest first, and removes the pages of older ones', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    const a = await repo.backups.save('{"schema":1}')
    await new Promise((r) => setTimeout(r, 2))
    const b = await repo.backups.save('{"schema":1}')
    await new Promise((r) => setTimeout(r, 2))
    const c = await repo.backups.save('{"schema":2}')
    expect((await repo.backups.list()).map((h) => h.id)).toEqual([c.id, b.id])
    expect(await repo.backups.get(a.id)).toBeNull()
    expect(await rt.store.get('backupPages', `${a.id}:0`)).toBeNull()
  })

  it('fails rather than return part of a backup when a page is missing', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    const head = await repo.backups.save(JSON.stringify({ schema: 1, text: 'x'.repeat(PAGE_BYTES) }))
    await rt.store.remove('backupPages', `${head.id}:1`)
    await expect(repo.backups.get(head.id)).rejects.toThrow('page 1 is missing')
  })

  it('Delete everything removes them, and the next run marks the empty store current', async () => {
    const { repo, store } = await v1()
    await migrateStore(repo, store)
    expect(await repo.backups.list()).toHaveLength(1)
    await repo.wipe()
    expect(await store.list('backups')).toEqual([])
    expect(await store.list('backupPages')).toEqual([])
    expect(await schemaOf(store)).toBeNull()
    await migrateStore(repo, store)
    expect(await schemaOf(store)).toMatchObject({ version: 4 })
    expect(await repo.backups.list()).toEqual([])
  })
})

describe('step 2-upgrade-backup (#281)', () => {
  it('moves a backup that parses into the account backups with its own time, and removes the meta copy', async () => {
    const { rt, repo, store } = await v1()
    const old = await exportBackup(repo, 1)
    await repo.meta.put('upgrade', { at: '2026-10-01T00:00:00.000Z', backup: old })
    await migrateStore(repo, store)
    const heads = await repo.backups.list()
    expect(heads).toHaveLength(2)
    // The backup taken just now stays the latest; the moved one keeps its older time.
    expect(heads[1].at).toBe('2026-10-01T00:00:00.000Z')
    expect(await repo.backups.get(heads[1].id)).toBe(old)
    expect(await rt.store.get('meta', 'upgrade')).toBeNull()
  })

  it('removes a meta copy that does not parse, keeping nothing from it', async () => {
    const { rt, repo, store } = await v1()
    await repo.meta.put('upgrade', { at: '2026-10-01T00:00:00.000Z', backup: '{"not":' })
    await migrateStore(repo, store)
    expect(await repo.backups.list()).toHaveLength(1)
    expect(await rt.store.get('meta', 'upgrade')).toBeNull()
  })

  it('run again after stopping before the meta copy was removed, keeps the backup once', async () => {
    const { repo } = await v1()
    const old = await exportBackup(repo, 1)
    await repo.meta.put('upgrade', { at: '2026-10-01T00:00:00.000Z', backup: old })
    const step = STEPS.find((s) => s.id === '2-upgrade-backup')!
    await repo.backups.save(old, '2026-10-01T00:00:00.000Z')
    await step.after!(repo)
    expect(await repo.backups.list()).toHaveLength(1)
    expect(await repo.meta.get('upgrade')).toBeNull()
  })
})
