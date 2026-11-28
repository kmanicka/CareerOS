import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { LIST_LIMIT } from '../runtime/limits'
import { createRepo } from './repo'
import { newId } from './ids'
import type { FitRead, Rec, Source, Target, ResumeDoc } from './types'

const T = '2026-01-01T00:00:00.000Z'
const mk = () => createRepo(localRuntime().store)
const src = (id: string): Source => ({
  id,
  kind: 'typed',
  name: 'Notes',
  text: 'Jordan Rivera led Acme billing.',
  addedAt: T
})
const skill = (id: string, sourceId: string): Rec => ({
  id,
  kind: 'skill',
  name: 'SQL',
  updatedAt: T,
  prov: { sourceId, quote: 'SQL', review: 'unreviewed' }
})
const target = (id: string): Target => ({
  id,
  sourceId: 's1',
  company: 'Globex',
  role: 'Analyst',
  requirements: [{ id: 'r1', text: 'SQL', tier: 'core', quote: 'SQL' }],
  knockouts: [],
  tier: 2,
  tierSetBy: 'app',
  reason: 'fits',
  nextStep: 'apply',
  status: 'To apply',
  addedAt: T
})
const fit = (id: string, targetId: string, createdAt: string): FitRead => ({
  id,
  targetId,
  items: [{ requirementId: 'r1', result: 'met', recordIds: ['k1'], note: 'n' }],
  gaps: [],
  verdict: 'apply',
  reason: 'ok',
  createdAt
})
const resume = (id: string): ResumeDoc => ({
  id,
  targetId: 't1',
  createdAt: T,
  lines: [{ id: 'l1', section: 'skills', text: 'SQL', restsOn: ['k1'], needsConfirm: false }]
})

describe('repo collections', () => {
  it('puts, gets, lists and removes in every collection', async () => {
    const repo = mk()
    const cases = [
      [repo.sources, src('s1'), src('s2')],
      [repo.records, skill('k1', 's1'), skill('k2', 's1')],
      [repo.targets, target('t1'), target('t2')],
      [repo.fitReads, fit('f1', 't1', T), fit('f2', 't1', T)],
      [repo.resumes, resume('u1'), resume('u2')]
    ] as const
    for (const [col, a, b] of cases) {
      const c = col as {
        all(): Promise<unknown[]>
        get(id: string): Promise<unknown>
        put(d: never): Promise<void>
        remove(id: string): Promise<void>
      }
      await c.put(a as never)
      await c.put(b as never)
      expect(await c.get(a.id)).toEqual(a)
      expect(await c.get('nope')).toBeNull()
      expect(await c.all()).toHaveLength(2)
      await c.remove(a.id)
      expect(await c.get(a.id)).toBeNull()
      expect(await c.all()).toEqual([b])
    }
  })

  it('stores direction, null until set', async () => {
    const repo = mk()
    expect(await repo.direction()).toBeNull()
    await repo.setDirection({ wants: 'billing analytics', limits: 'remote only', skipped: false })
    expect(await repo.direction()).toEqual({ wants: 'billing analytics', limits: 'remote only', skipped: false })
  })
})

describe('newId', () => {
  it('has prefix, safe characters and at least 12 random characters', () => {
    const a = newId('rec')
    expect(a).toMatch(/^rec_[A-Za-z0-9_]{12,}$/)
    expect(newId('rec')).not.toBe(a)
  })
})

describe('repo operations', () => {
  it('setReview changes prov.review and the time it was changed, nothing else', async () => {
    const repo = mk()
    const before = skill('k1', 's1')
    await repo.records.put(before)
    const t0 = new Date().toISOString()
    await repo.setReview('k1', 'confirmed')
    const after = (await repo.records.get('k1'))!
    expect(after.prov.review).toBe('confirmed')
    expect(after.updatedAt >= t0).toBe(true)
    expect({ ...after, updatedAt: before.updatedAt, prov: { ...after.prov, review: 'unreviewed' } }).toEqual(before)
    await expect(repo.setReview('missing', 'rejected')).resolves.toBeUndefined()
  })

  it('removeSource removes its records and leaves others', async () => {
    const repo = mk()
    await repo.sources.put(src('s1'))
    await repo.sources.put(src('s2'))
    await repo.records.put(skill('k1', 's1'))
    await repo.records.put(skill('k2', 's2'))
    await repo.removeSource('s1')
    expect(await repo.sources.all()).toEqual([src('s2')])
    expect((await repo.records.all()).map((r) => r.id)).toEqual(['k2'])
  })

  it('removeSource also removes the LinkedIn snapshot and edits when they came from that source, and only then', async () => {
    const repo = mk()
    await repo.sources.put(src('s1'))
    await repo.sources.put(src('s2'))
    await repo.meta.put('linkedin', { sourceId: 's1', headline: 'h' })
    await repo.meta.put('linkedinEdits', { edits: [] })
    await repo.removeSource('s2')
    expect(await repo.meta.get('linkedin')).not.toBeNull()
    expect(await repo.meta.get('linkedinEdits')).not.toBeNull()
    await repo.removeSource('s1')
    expect(await repo.meta.get('linkedin')).toBeNull()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
  })

  it('latestFit returns the newest for that target', async () => {
    const repo = mk()
    await repo.fitReads.put(fit('f1', 't1', '2026-01-01T00:00:00.000Z'))
    await repo.fitReads.put(fit('f2', 't1', '2026-03-01T00:00:00.000Z'))
    await repo.fitReads.put(fit('f3', 't1', '2026-02-01T00:00:00.000Z'))
    await repo.fitReads.put(fit('f4', 't2', '2026-09-01T00:00:00.000Z'))
    expect((await repo.latestFit('t1'))!.id).toBe('f2')
    expect(await repo.latestFit('none')).toBeNull()
  })

  it('wipe empties everything', async () => {
    const repo = mk()
    await repo.sources.put(src('s1'))
    await repo.records.put(skill('k1', 's1'))
    await repo.targets.put(target('t1'))
    await repo.fitReads.put(fit('f1', 't1', T))
    await repo.resumes.put(resume('u1'))
    await repo.setDirection({ wants: 'x', limits: 'y', skipped: true })
    await repo.meta.put('linkedin', { headline: 'h' })
    await repo.meta.put('linkedinEdits', { edits: [] })
    await repo.wipe()
    expect(await repo.meta.get('linkedin')).toBeNull()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
    for (const c of [repo.sources, repo.records, repo.targets, repo.fitReads, repo.resumes])
      expect(await c.all()).toEqual([])
    expect(await repo.direction()).toBeNull()
  })

  it('wipe reports progress as done of total, ending at the total, and clears the setup marker', async () => {
    const repo = mk()
    await repo.sources.put(src('s1'))
    await repo.records.put(skill('k1', 's1'))
    await repo.meta.put('setup', { id: 'setup', dismissed: true })
    const seen: [number, number][] = []
    await repo.wipe((done, total) => seen.push([done, total]))
    expect(seen.length).toBeGreaterThan(2)
    const total = seen[0][1]
    expect(seen[0][0]).toBe(0)
    expect(seen.every(([, t]) => t === total)).toBe(true)
    expect(seen.map(([d]) => d)).toEqual([...seen.map(([d]) => d)].sort((a, b) => a - b))
    expect(seen[seen.length - 1]).toEqual([total, total])
    expect(await repo.meta.get('setup')).toBeNull()
  })

  // The Claude store returns at most LIST_LIMIT items for one read (runtime/artifact.ts).
  const capped = () => {
    const store = localRuntime().store
    return { ...store, list: async <T>(c: string) => (await store.list<T>(c)).slice(0, LIST_LIMIT) }
  }

  it('wipe deletes a store with more than one read of records, and reports the growing total', async () => {
    const store = capped()
    const repo = createRepo(store)
    const n = LIST_LIMIT * 2 + 50
    for (let i = 0; i < n; i++) await repo.records.put(skill(`k${i}`, 's1'))
    await repo.targets.put(target('t1'))
    const seen: [number, number][] = []
    await repo.wipe((done, total) => seen.push([done, total]))
    expect(await store.list('records')).toEqual([])
    expect(await repo.targets.all()).toEqual([])
    const [last] = seen.slice(-1)
    expect(last[0]).toBe(last[1])
    expect(last[0]).toBe(n + 1 + 5) // every record, the job, and the five named documents
    expect(seen.map(([d]) => d)).toEqual([...seen.map(([d]) => d)].sort((a, b) => a - b))
  })

  it('wipe fails, rather than saying it worked, when a document is still there after it was removed', async () => {
    const store = localRuntime().store
    const repo = createRepo({ ...store, remove: async (c, id) => (c === 'records' ? undefined : store.remove(c, id)) })
    await repo.records.put(skill('k1', 's1'))
    await expect(repo.wipe()).rejects.toThrow(/still there/)
  })

  it('wipe fails when a named document cannot be removed', async () => {
    const store = localRuntime().store
    const repo = createRepo({
      ...store,
      remove: async (c, id) => (c === 'meta' && id === 'direction' ? undefined : store.remove(c, id))
    })
    await repo.setDirection({ wants: 'x', limits: 'y', skipped: true })
    await expect(repo.wipe()).rejects.toThrow(/meta\/direction/)
  })
})
