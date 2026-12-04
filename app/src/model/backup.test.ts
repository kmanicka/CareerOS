import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { baseOf, createRepo, type Repo } from './repo'
import { RestoreError, checkBackup, exportBackup, importBackup } from './backup'
import { STEPS } from './migrations'
import { V1_BACKUP } from '../test/fixtures/backupFixtures'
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
    expect(head.schema).toBe(4)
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
    [JSON.stringify({ app: 'careeros', schema: 5 }), 'newer-schema'],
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
    expect(await b.meta.get('linkedin')).toEqual({ ...snap, rev: 1 })
    expect(await b.meta.get('linkedinEdits')).toEqual({ ...edits, rev: 1 })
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

  it('round-trips the status dates and end states, and restores an older job without them', async () => {
    const a = await seeded()
    const old = (await a.targets.get('t1'))!
    await a.targets.put({ ...old, id: 't2', status: 'Offer', statusSince: '2026-11-20', dueOn: '2026-12-04' })
    await a.targets.put({ ...old, id: 't3', status: 'Accepted', statusSince: '2026-11-25' })
    await a.targets.put({ ...old, id: 't4', status: 'Declined' })
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, await exportBackup(a))).toEqual({ ok: true })
    expect(await dump(b)).toEqual(await dump(a))
    const back = await b.targets.get('t1')
    expect(back).toEqual(old)
    expect(back).not.toHaveProperty('statusSince')
    expect(await b.targets.get('t2')).toMatchObject({ statusSince: '2026-11-20', dueOn: '2026-12-04' })
  })
  it('refuses a backup whose job date is not a day', async () => {
    const o = JSON.parse(await exportBackup(await seeded()))
    o.targets[0].dueOn = 'next week'
    expect(checkBackup(JSON.stringify(o))).toEqual({ ok: false, reason: 'bad-json' })
  })

  it('round-trips what made each generated document and when a fact was reviewed, and restores older ones without them (#287)', async () => {
    const a = await seeded()
    const gen = { task: 'readResume', version: 1, tier: 'default' as const, at: T }
    const p1 = (await a.records.get('p1'))!
    await a.records.put({ ...p1, prov: { ...p1.prov, gen, reviewedAt: T } })
    await a.targets.put({ ...(await a.targets.get('t1'))!, gen: { ...gen, task: 'readPosting' } })
    await a.fitReads.put({ ...(await a.fitReads.get('f1'))!, gen: { ...gen, task: 'assessFit', tier: 'complex' } })
    await a.resumes.put({ ...(await a.resumes.get('u1'))!, gen: { ...gen, task: 'writeResume', tier: 'complex' } })
    const edits = { edits: [], createdAt: T, takenAt: T, gen: { ...gen, task: 'writeLinkedInEdits' } }
    await a.meta.put('linkedinEdits', edits)
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, await exportBackup(a))).toEqual({ ok: true })
    expect((await b.records.get('p1'))?.prov).toMatchObject({ gen, reviewedAt: T })
    expect((await b.targets.get('t1'))?.gen?.task).toBe('readPosting')
    expect((await b.fitReads.get('f1'))?.gen).toMatchObject({ task: 'assessFit', tier: 'complex' })
    expect((await b.resumes.get('u1'))?.gen?.task).toBe('writeResume')
    expect((await b.records.get('a1'))?.prov).not.toHaveProperty('gen')
    expect((await b.meta.get<typeof edits>('linkedinEdits'))?.gen?.task).toBe('writeLinkedInEdits')
  })
  it('refuses a backup whose task stamp does not fit', async () => {
    const o = JSON.parse(await exportBackup(await seeded()))
    o.fitReads[0].gen = { task: 'assessFit', version: 0, tier: 'default', at: T }
    expect(checkBackup(JSON.stringify(o))).toEqual({ ok: false, reason: 'bad-json' })
  })

  it('round-trips what the person left off a resume, and restores an older resume without it (#72)', async () => {
    const a = await seeded()
    const old = (await a.resumes.get('u1'))!
    const leaveOut = { records: ['p1'], dates: ['e1'], foldFrom: 'p2' }
    await a.resumes.put({ ...old, id: 'u2', createdAt: '2026-11-02T00:00:00.000Z', leaveOut })
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, await exportBackup(a))).toEqual({ ok: true })
    expect(await dump(b)).toEqual(await dump(a))
    expect(await b.resumes.get('u1')).not.toHaveProperty('leaveOut')
    expect((await b.resumes.get('u2'))?.leaveOut).toEqual(leaveOut)
  })
  it('refuses a backup whose left-out choices do not fit', async () => {
    const o = JSON.parse(await exportBackup(await seeded()))
    o.resumes[0].leaveOut = { records: 'p1', dates: [] }
    expect(checkBackup(JSON.stringify(o))).toEqual({ ok: false, reason: 'bad-json' })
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

  it('restores a 1.x schema 1 file with no conversations, and marks the store schema 2', async () => {
    expect(checkBackup(V1_BACKUP)).toEqual({ ok: true })
    const b = createRepo(localRuntime().store)
    await b.chats.save({
      id: 'c1',
      title: 'Old',
      titleBy: 'app',
      topic: { kind: 'topic' },
      coach: 'career',
      createdAt: T,
      updatedAt: T,
      messages: []
    })
    expect(await importBackup(b, V1_BACKUP)).toEqual({ ok: true })
    const file = JSON.parse(V1_BACKUP)
    // A restore writes each document new, so each has rev 1.
    // all() lists by id (repo.ts).
    const saved = (docs: { id: string }[]) => docs.map((d) => ({ ...d, rev: 1 })).sort((x, y) => (x.id < y.id ? -1 : 1))
    expect(await b.records.all()).toEqual(saved(file.records))
    expect(await b.targets.all()).toEqual(saved(file.targets))
    expect(await b.direction()).toEqual({ ...file.direction, rev: 1 })
    expect(await b.meta.get('setup')).toEqual({ id: 'setup', dismissed: true, rev: 1 })
    expect(await b.chats.list()).toEqual([])
    expect(await b.meta.get('schema')).toMatchObject({ version: 4, steps: STEPS.map((s) => s.id) })
    expect(JSON.parse(await exportBackup(b)).schema).toBe(4)
  })

  it('round-trips schema 2 and marks the store current', async () => {
    const a = await seeded()
    const json = await exportBackup(a)
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, json)).toEqual({ ok: true })
    expect(await dump(b)).toEqual(await dump(a))
    expect(await b.meta.get('schema')).toEqual({
      id: 'schema',
      version: 4,
      steps: STEPS.map((s) => s.id),
      history: [],
      rev: 1
    })
    expect(JSON.parse(await exportBackup(b))).toEqual({ ...JSON.parse(json), exportedAt: expect.any(String) })
  })

  it('keeps the backups in the account through a restore, and backup files never hold them', async () => {
    const b = await seeded()
    const kept = await b.backups.save(await exportBackup(b, 1))
    expect(JSON.parse(await exportBackup(b))).not.toHaveProperty('backups')
    expect(await importBackup(b, V1_BACKUP)).toEqual({ ok: true })
    expect((await b.backups.list()).map((h) => h.id)).toEqual([kept.id])
  })

  it('puts back the schema document that was there when a restore fails', async () => {
    const rt = localRuntime()
    const b = createRepo(rt.store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    const put = rt.store.put.bind(rt.store)
    rt.store.put = (async (c: string, id: string, doc: unknown) => {
      if (c === 'meta' && id === 'schema') throw new Error('store down')
      return put(c, id, doc)
    }) as typeof rt.store.put
    const err = await importBackup(b, V1_BACKUP).catch((e: unknown) => e)
    expect((err as RestoreError).undone).toBe(true)
    expect(await b.meta.get('schema')).toBeNull()
    expect((await b.sources.all()).map((s) => s.id)).toEqual(['old'])
  })

  it('checkBackup judges a file without touching stored data', async () => {
    const json = await exportBackup(await seeded())
    expect(checkBackup(json)).toEqual({ ok: true })
    expect(checkBackup('nope')).toEqual({ ok: false, reason: 'bad-json' })
    expect(checkBackup('{"app":"x"}')).toEqual({ ok: false, reason: 'not-careeros' })
    expect(checkBackup('{"app":"careeros","schema":99}')).toEqual({ ok: false, reason: 'newer-schema' })
    expect(checkBackup('{"app":"careeros","schema":1}')).toEqual({ ok: false, reason: 'bad-json' })
  })

  it('puts back what was here when a write fails, and says nothing changed', async () => {
    const json = await exportBackup(await seeded())
    const rt = localRuntime()
    const b = createRepo(rt.store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    await b.meta.put('setup', { id: 'setup', dismissed: true })
    const before = await dump(b)
    const put = rt.store.put.bind(rt.store)
    let n = 0
    rt.store.put = (async (c: string, id: string, doc: unknown) => {
      if (++n === 4) throw new Error('store down')
      return put(c, id, doc)
    }) as typeof rt.store.put
    const err = await importBackup(b, json).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(RestoreError)
    expect((err as RestoreError).undone).toBe(true)
    expect(await dump(b)).toEqual(before)
    expect(await b.meta.get('setup')).toEqual({ id: 'setup', dismissed: true, rev: 1 })
  })

  it('says the data is partial when putting it back fails too, and a second import ends in exactly the backup', async () => {
    const a = await seeded()
    const json = await exportBackup(a)
    const rt = localRuntime()
    const b = createRepo(rt.store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    const put = rt.store.put.bind(rt.store)
    let broken = true
    rt.store.put = (async (c: string, id: string, doc: unknown) => {
      if (broken && baseOf(c) === 'sources') throw new Error('store down')
      return put(c, id, doc)
    }) as typeof rt.store.put
    const err = await importBackup(b, json).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(RestoreError)
    expect((err as RestoreError).undone).toBe(false)
    broken = false
    expect(await importBackup(b, json)).toEqual({ ok: true })
    expect(await dump(b)).toEqual(await dump(a))
  })

  it('changes nothing when what is here cannot be read first', async () => {
    const json = await exportBackup(await seeded())
    const rt = localRuntime()
    const b = createRepo(rt.store)
    await b.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
    const list = rt.store.list.bind(rt.store)
    rt.store.list = (async () => {
      throw new Error('store down')
    }) as typeof rt.store.list
    const err = await importBackup(b, json).catch((e: unknown) => e)
    expect((err as RestoreError).undone).toBe(true)
    rt.store.list = list
    expect((await b.sources.all()).map((s) => s.id)).toEqual(['old'])
  })

  it('round-trips that setup was skipped, and a backup without it leaves it unset', async () => {
    const a = await seeded()
    await a.meta.put('setup', { id: 'setup', dismissed: true })
    const json = await exportBackup(a)
    expect(JSON.parse(json).setup).toEqual({ dismissed: true })
    const b = createRepo(localRuntime().store)
    expect(await importBackup(b, json)).toEqual({ ok: true })
    expect(await b.meta.get('setup')).toEqual({ id: 'setup', dismissed: true, rev: 1 })
    const older = JSON.parse(json)
    delete older.setup
    expect(await importBackup(b, JSON.stringify(older))).toEqual({ ok: true })
    expect(await b.meta.get('setup')).toBeNull()
  })
})
