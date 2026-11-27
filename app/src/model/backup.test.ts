import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { createRepo, type Repo } from './repo'
import { checkBackup, exportBackup, importBackup } from './backup'
import type { Rec } from './types'

const T = '2026-01-01T00:00:00.000Z'

async function seeded(): Promise<Repo> {
  const repo = createRepo(localRuntime().store)
  await repo.sources.put({ id: 's1', kind: 'resume', name: 'Resume', text: 'Jordan Rivera, Acme', addedAt: T })
  const recs: Rec[] = [
    {
      id: 'p1',
      kind: 'person',
      name: 'Jordan Rivera',
      updatedAt: T,
      prov: { sourceId: 's1', quote: 'Jordan Rivera', review: 'confirmed' }
    },
    {
      id: 'a1',
      kind: 'achievement',
      positionId: 'x',
      text: 'Cut costs 20%',
      numbers: ['20%'],
      updatedAt: T,
      prov: { sourceId: 's1', quote: '20%', review: 'unreviewed' }
    }
  ]
  for (const r of recs) await repo.records.put(r)
  await repo.targets.put({
    id: 't1',
    sourceId: 's1',
    company: 'Initech',
    role: 'Lead',
    requirements: [],
    knockouts: ['visa'],
    tier: 1,
    tierSetBy: 'person',
    reason: 'r',
    nextStep: 'n',
    status: 'Applied',
    addedAt: T
  })
  await repo.fitReads.put({
    id: 'f1',
    targetId: 't1',
    items: [],
    gaps: ['r1'],
    verdict: 'skip',
    reason: 'x',
    createdAt: T
  })
  await repo.resumes.put({
    id: 'u1',
    targetId: 't1',
    createdAt: T,
    lines: [{ id: 'l1', section: 'summary', text: 'hi', restsOn: [], needsConfirm: true }]
  })
  await repo.setDirection({ wants: 'a', limits: 'b', skipped: false })
  return repo
}

const dump = async (r: Repo) => ({
  s: await r.sources.all(),
  k: await r.records.all(),
  t: await r.targets.all(),
  f: await r.fitReads.all(),
  u: await r.resumes.all(),
  d: await r.direction()
})

describe('backup', () => {
  it('round-trips all data and writes the header', async () => {
    const a = await seeded()
    const json = await exportBackup(a)
    const head = JSON.parse(json)
    expect(head.app).toBe('careeros')
    expect(head.schema).toBe(1)
    expect(new Date(head.exportedAt).toISOString()).toBe(head.exportedAt)
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, json)).toEqual({ ok: true })
    expect(await dump(b)).toEqual(await dump(a))
  })

  it('replaces existing data rather than merging', async () => {
    const a = await seeded()
    const json = await exportBackup(a)
    const b = createRepo(localRuntime().store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    await importBackup(b, json)
    expect((await b.sources.all()).map((s) => s.id)).toEqual(['s1'])
  })

  it('exports a repo with no direction and re-imports it', async () => {
    const a = createRepo(localRuntime().store)
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, await exportBackup(a))).toEqual({ ok: true })
    expect(await b.direction()).toBeNull()
  })

  it.each([
    ['{}', 'not-careeros'],
    ['[]', 'not-careeros'],
    [JSON.stringify({ app: 'careeros', schema: 2 }), 'newer-schema'],
    ['{', 'bad-json']
  ])('rejects %s as %s and changes nothing', async (input, reason) => {
    const repo = await seeded()
    const before = await dump(repo)
    expect(await importBackup(repo, input)).toEqual({ ok: false, reason })
    expect(await dump(repo)).toEqual(before)
  })

  it('rejects a careeros file that does not fit the model and changes nothing', async () => {
    const repo = await seeded()
    const before = await dump(repo)
    const bad = JSON.stringify({
      app: 'careeros',
      schema: 1,
      exportedAt: T,
      sources: [{ id: 1 }],
      records: [],
      targets: [],
      fitReads: [],
      resumes: [],
      direction: null
    })
    expect(await importBackup(repo, bad)).toEqual({ ok: false, reason: 'bad-json' })
    expect(await dump(repo)).toEqual(before)
  })

  it('strips unknown extra fields', async () => {
    const a = await seeded()
    const o = JSON.parse(await exportBackup(a))
    o.extra = 1
    o.sources[0].surprise = 'x'
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, JSON.stringify(o))).toEqual({ ok: true })
    expect(await b.sources.all()).toEqual(await a.sources.all())
  })

  it('round-trips the LinkedIn snapshot and edits', async () => {
    const a = await seeded()
    const snap = {
      headline: 'h',
      about: 'a',
      positions: [{ recordId: 'p1', title: 't', organization: 'o', description: 'd' }],
      takenAt: T,
      sourceId: 's1'
    }
    const edits = { edits: [{ field: 'headline', proposed: 'x', restsOn: ['p1'] }], createdAt: T, takenAt: T }
    await a.meta.put('linkedin', snap)
    await a.meta.put('linkedinEdits', edits)
    const json = await exportBackup(a)
    expect(JSON.parse(json)).toMatchObject({ linkedin: snap, linkedinEdits: edits })
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, json)).toEqual({ ok: true })
    expect(await b.meta.get('linkedin')).toEqual(snap)
    expect(await b.meta.get('linkedinEdits')).toEqual(edits)
  })
  it('restores an older backup without them, and the wipe clears what was there', async () => {
    const a = await seeded()
    const old = JSON.parse(await exportBackup(a))
    expect(old.linkedin).toBeUndefined()
    const b = createRepo(localRuntime().store)
    await b.meta.put('linkedin', { headline: 'old' })
    expect(await importBackup(b, JSON.stringify(old))).toEqual({ ok: true })
    expect(await b.meta.get('linkedin')).toBeNull()
  })
  it('refuses a backup whose LinkedIn snapshot does not fit', async () => {
    const a = await seeded()
    const bad = { ...JSON.parse(await exportBackup(a)), linkedin: { headline: 5 } }
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, JSON.stringify(bad))).toEqual({ ok: false, reason: 'bad-json' })
  })

  it('reports progress through the wipe and every write, ending at the total', async () => {
    const a = await seeded()
    const json = await exportBackup(a)
    const b = createRepo(localRuntime().store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    const seen: [number, number][] = []
    expect(await importBackup(b, json, (done, total) => seen.push([done, total]))).toEqual({ ok: true })
    const total = seen[0][1]
    expect(seen.every(([, t]) => t === total)).toBe(true)
    expect(seen[seen.length - 1]).toEqual([total, total])
    expect(seen.map(([d]) => d)).toEqual([...seen.map(([d]) => d)].sort((x, y) => x - y))
    expect(total).toBeGreaterThanOrEqual(6) // the six documents of the seeded backup, plus the wipe
  })

  it('reports nothing for a file it refuses', async () => {
    const seen: number[] = []
    expect(await importBackup(createRepo(localRuntime().store), '{"app":"x"}', (d) => seen.push(d))).toMatchObject({
      ok: false
    })
    expect(seen).toEqual([])
  })

  it('checkBackup judges a file without touching stored data', async () => {
    const json = await exportBackup(await seeded())
    expect(checkBackup(json)).toEqual({ ok: true })
    expect(checkBackup('nope')).toEqual({ ok: false, reason: 'bad-json' })
    expect(checkBackup('{"app":"x"}')).toEqual({ ok: false, reason: 'not-careeros' })
    expect(checkBackup('{"app":"careeros","schema":99}')).toEqual({ ok: false, reason: 'newer-schema' })
    expect(checkBackup('{"app":"careeros","schema":1}')).toEqual({ ok: false, reason: 'bad-json' })
  })
})
