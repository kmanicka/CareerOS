// The learning data (#529, PRD v2.5 8.1, 8.2, 11.1, 11.2): learning paths and the learning log, their schemas and
// limits, backups and Delete everything, and the format 4 step that turns each learning plan into a path.
import { describe, expect, it } from 'vitest'
import { LEARN_LIMITS, MAX_LEARN_LOG, MAX_LEARNING_PATHS } from '../runtime/limits'
import { localRuntime } from '../runtime/local'
import { aLearningPlan, aFirstWeek, aTarget } from '../test/builders'
import { exportBackup, importBackup } from './backup'
import { FullError } from './errors'
import { PLAN_DO, PLAN_DO_MORE, PLAN_WRITE, pathFrom, pathOfPlan, tickStep } from './learning'
import { migrateStore } from './migrate'
import { STEPS } from './migrations'
import { HOURS, pathFromPlan, plansToPaths } from './migrations/learning'
import { createRepo } from './repo'
import { LearnLogEntrySchema, LearningPathSchema } from './schemas'
import type { LearnLogEntry, LearningPath, Plan, SchemaDoc } from './types'

const AT = '2026-12-03T10:00:00.000Z'
const DESIGN: LearningPath = {
  id: 'path_1',
  goal: 'System design at staff level',
  gap: 'Lead the design of large-scale distributed systems',
  targetIds: ['tgt_stripe', 'tgt_datadog'],
  steps: [
    { id: 's1', text: 'Design a rate limiter for a multi-region API.', hours: 4, week: 2, done: true },
    { id: 's2', text: 'Talk through one 45-minute design out loud.', hours: 2.5, week: 2, done: false }
  ],
  hoursPerWeek: 6,
  start: '2026-11-23',
  resources: [
    {
      id: 'r1',
      link: 'https://observability-notes.dev/metrics-pipeline',
      title: 'Designing a metrics pipeline',
      says: 'A long read on building a metrics ingestion pipeline.',
      from: 'claude',
      added: '2026-12-03'
    },
    { id: 'r2', link: 'https://github.com/jordan-lee/ratelimiter-notes', from: 'you', added: '2026-12-02' }
  ],
  addedAt: AT,
  updatedAt: AT
}
const ENTRY: LearnLogEntry = {
  id: 'learn_1',
  date: '2026-12-02',
  hours: 2.5,
  what: 'Designed a rate limiter for a multi-region payments API and wrote up the trade-offs.',
  link: 'https://github.com/jordan-lee/ratelimiter-notes',
  pathId: DESIGN.id,
  factId: 'rec_1',
  addedAt: AT,
  updatedAt: AT
}
const path = (n: number): LearningPath => ({ ...DESIGN, id: `path_${n}` })
const entry = (n: number): LearnLogEntry => ({ ...ENTRY, id: `learn_${n}` })

describe('the learning path schema', () => {
  it('takes a path, one with no gap, steps or resources, and halves of an hour', () => {
    expect(LearningPathSchema.parse(DESIGN)).toEqual(DESIGN)
    const { gap: _g, ...bare } = { ...DESIGN, steps: [], resources: [] }
    void _g
    expect(LearningPathSchema.parse(bare)).toEqual(bare)
  })

  const step = DESIGN.steps[0]
  it.each([
    ['no goal', { goal: '' }],
    ['a goal over its limit', { goal: 'x'.repeat(LEARN_LIMITS.goal + 1) }],
    ['a start that isn’t a day', { start: 'Nov 23' }],
    ['no hours a week', { hoursPerWeek: 0 }],
    ['too many hours a week', { hoursPerWeek: LEARN_LIMITS.hoursPerWeek + 1 }],
    ['an empty step', { steps: [{ ...step, text: '' }] }],
    ['a step of no hours', { steps: [{ ...step, hours: 0 }] }],
    ['a step of a third of an hour', { steps: [{ ...step, hours: 1.3 }] }],
    ['a step in week 0', { steps: [{ ...step, week: 0 }] }],
    ['two steps with one id', { steps: [step, { ...step, text: 'Again' }] }],
    ['too many steps', { steps: Array.from({ length: LEARN_LIMITS.steps + 1 }, (_, i) => ({ ...step, id: `s${i}` })) }],
    ['a resource that isn’t https', { resources: [{ ...DESIGN.resources[1], link: 'http://example.com' }] }],
    ['a resource that isn’t a link', { resources: [{ ...DESIGN.resources[1], link: 'javascript:alert(1)' }] }],
    ['a resource from elsewhere', { resources: [{ ...DESIGN.resources[1], from: 'web' }] }],
    ['two resources with one id', { resources: [DESIGN.resources[1], DESIGN.resources[1]] }],
    ['too many linked jobs', { targetIds: Array.from({ length: LEARN_LIMITS.linkedJobs + 1 }, (_, i) => `t${i}`) }]
  ])('refuses %s', (_, bad) => {
    expect(LearningPathSchema.safeParse({ ...DESIGN, ...bad }).success).toBe(false)
  })
})

describe('the learning log schema', () => {
  it('takes a line with or without a link, a path and a fact', () => {
    expect(LearnLogEntrySchema.parse(ENTRY)).toEqual(ENTRY)
    const { link: _l, pathId: _p, factId: _f, ...bare } = ENTRY
    void [_l, _p, _f]
    expect(LearnLogEntrySchema.parse(bare)).toEqual(bare)
  })

  it.each([
    ['a date that isn’t a day', { date: '2026-12-02T09:00' }],
    ['no hours', { hours: 0 }],
    ['more than a day of hours', { hours: LEARN_LIMITS.logHours + 0.5 }],
    ['hours that aren’t halves', { hours: 1.25 }],
    ['nothing learned', { what: '' }],
    ['what over its limit', { what: 'x'.repeat(LEARN_LIMITS.what + 1) }],
    ['a link that isn’t https', { link: 'github.com/jordan-lee' }]
  ])('refuses %s', (_, bad) => {
    expect(LearnLogEntrySchema.safeParse({ ...ENTRY, ...bad }).success).toBe(false)
  })
})

describe('the learningPaths and learnLog collections', () => {
  it('keep their documents with a rev, and refuse a new one past the most', async () => {
    const repo = createRepo(localRuntime().store)
    for (let n = 0; n < MAX_LEARNING_PATHS; n++) await repo.learningPaths.put(path(n))
    for (let n = 0; n < MAX_LEARN_LOG; n++) await repo.learnLog.put(entry(n))
    expect(await repo.learningPaths.get('path_0')).toEqual({ ...path(0), rev: 1 })
    await expect(repo.learningPaths.put(path(MAX_LEARNING_PATHS))).rejects.toBeInstanceOf(FullError)
    await expect(repo.learnLog.put(entry(MAX_LEARN_LOG))).rejects.toBeInstanceOf(FullError)
    // Editing one already kept is not new; removing one makes room.
    expect(await repo.learningPaths.put({ ...path(0), hoursPerWeek: 4, rev: 1 })).toBe(2)
    await repo.learnLog.remove('learn_0')
    expect(await repo.learnLog.put(entry(MAX_LEARN_LOG))).toBe(1)
  })

  it('a backup holds them, a restore puts them back, one without them restores none, and wipe removes them', async () => {
    const from = createRepo(localRuntime().store)
    await from.learningPaths.put(DESIGN)
    await from.learnLog.put(ENTRY)
    const json = await exportBackup(from)
    expect(JSON.parse(json)).toMatchObject({
      schema: 4,
      learningPaths: [{ id: DESIGN.id }],
      learnLog: [{ id: ENTRY.id }]
    })
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.learningPaths.all()).toEqual([{ ...DESIGN, rev: 1 }])
    expect(await to.learnLog.all()).toEqual([{ ...ENTRY, rev: 1 }])
    const empty = await exportBackup(createRepo(localRuntime().store))
    expect(JSON.parse(empty)).not.toHaveProperty('learningPaths')
    expect(JSON.parse(empty)).not.toHaveProperty('learnLog')
    await importBackup(to, empty)
    expect(await to.learningPaths.all()).toEqual([])
    expect(await to.learnLog.all()).toEqual([])
    await from.wipe()
    expect(await from.learningPaths.all()).toEqual([])
    expect(await from.learnLog.all()).toEqual([])
  })

  it('a backup holding a path or a line that doesn’t fit is bad-json, and nothing changes', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.learningPaths.put(DESIGN)
    await repo.learnLog.put(ENTRY)
    const good = JSON.parse(await exportBackup(repo))
    for (const bad of [
      { ...good, learningPaths: [{ ...DESIGN, resources: [{ ...DESIGN.resources[0], link: 'javascript:alert(1)' }] }] },
      { ...good, learnLog: [{ ...ENTRY, hours: -1 }] },
      { ...good, learnLog: Array.from({ length: MAX_LEARN_LOG + 1 }, (_, n) => entry(n)) }
    ]) {
      expect(await importBackup(repo, JSON.stringify(bad))).toEqual({ ok: false, reason: 'bad-json' })
      expect(await repo.learningPaths.all()).toEqual([{ ...DESIGN, rev: 1 }])
      expect(await repo.learnLog.all()).toEqual([{ ...ENTRY, rev: 1 }])
    }
  })
})

type LearningPlan = Extract<Plan, { kind: 'learning' }>
const plan = (over: Partial<LearningPlan> = {}) => aLearningPlan(over) as LearningPlan

describe('a learning plan as a path', () => {
  it('has one step a week, worded as the plan showed it, with its ticks, jobs and day', () => {
    const p = plan({
      gap: 'Kubernetes',
      targetIds: ['tgt_1', 'tgt_2'],
      weeks: 4,
      done: [0, 2],
      wording: [null, 'Run one service of your own on a small cluster.', '  ', null],
      createdAt: '2026-11-20T09:00:00.000Z',
      updatedAt: AT
    })
    const out = pathFromPlan(p, ['Datadog', 'Snowflake', 'Datadog'])
    expect(LearningPathSchema.parse(out)).toEqual(out)
    expect(out).toMatchObject({
      id: 'path_plan_1',
      goal: 'Kubernetes',
      gap: 'Kubernetes',
      targetIds: ['tgt_1', 'tgt_2'],
      hoursPerWeek: HOURS,
      start: '2026-11-20',
      resources: [],
      planId: 'plan_1',
      addedAt: '2026-11-20T09:00:00.000Z',
      updatedAt: AT
    })
    expect(out.steps).toEqual([
      {
        id: 's1',
        text: 'Read how Datadog and Snowflake describe Kubernetes, and write down the tasks it covers.',
        hours: HOURS,
        week: 1,
        done: true
      },
      { id: 's2', text: 'Run one service of your own on a small cluster.', hours: HOURS, week: 2, done: false },
      { id: 's3', text: PLAN_DO_MORE, hours: HOURS, week: 3, done: true },
      { id: 's4', text: PLAN_WRITE, hours: HOURS, week: 4, done: false }
    ])
  })

  it('takes three weeks when the plan doesn’t say, and folds two weeks’ work and writing into the last', () => {
    expect(pathFromPlan(plan(), []).steps.map((s) => s.text)).toEqual([
      'Read how the jobs that ask for it describe SQL, and write down the tasks it covers.',
      PLAN_DO,
      PLAN_WRITE
    ])
    expect(pathFromPlan(plan({ weeks: 2 }), ['Acme']).steps.map((s) => s.text)).toEqual([
      'Read how Acme describes SQL, and write down the tasks it covers.',
      `${PLAN_DO} ${PLAN_WRITE}`
    ])
  })

  it('clips a long gap to the goal’s limit, at a space', () => {
    const long = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ')
    const out = pathFromPlan(plan({ gap: long }), [])
    expect(out.goal.length).toBeLessThanOrEqual(LEARN_LIMITS.goal)
    expect(out.goal.endsWith('…')).toBe(true)
    expect(long.startsWith(out.goal.slice(0, -1))).toBe(true)
    expect(LearningPathSchema.safeParse(out).success).toBe(true)
  })
})

describe('step 4-learning-paths', () => {
  /** A store as 2.2 left it, with these plans and two jobs. */
  async function store22(plans: Plan[]) {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.targets.put(aTarget({ id: 'tgt_1', company: 'Stripe' }))
    await repo.targets.put(aTarget({ id: 'tgt_2', company: 'Plaid' }))
    for (const p of plans) await repo.plans.put(p)
    await rt.store.put('meta', 'prefs', { showChecks: false })
    const schema3: SchemaDoc = {
      id: 'schema',
      version: 3,
      steps: STEPS.filter((s) => s.to <= 3).map((s) => s.id),
      history: []
    }
    await rt.store.put<SchemaDoc>('meta', 'schema', schema3)
    return { rt, repo }
  }
  const PLANS = [
    plan({ id: 'plan_new', gap: 'Go', targetIds: ['tgt_2'], createdAt: '2026-11-02T00:00:00.000Z' }),
    plan({ id: 'plan_old', gap: 'SQL', targetIds: ['tgt_1', 'tgt_gone'], done: [0] }),
    plan({ id: 'plan_removed', gap: 'Rust', removed: true }),
    aFirstWeek({ id: 'plan_week' })
  ]

  it('turns each learning plan the person kept into a path, keeps every plan, and runs again to the same end', async () => {
    const { rt, repo } = await store22(PLANS)
    await migrateStore(repo, rt.store)
    const paths = await repo.learningPaths.all()
    expect(paths.map((p) => [p.id, p.goal, p.planId]).sort()).toEqual([
      ['path_plan_new', 'Go', 'plan_new'],
      ['path_plan_old', 'SQL', 'plan_old']
    ])
    const old = paths.find((p) => p.id === 'path_plan_old')!
    expect(old.steps[0]).toMatchObject({ text: expect.stringContaining('Read how Stripe describes SQL'), done: true })
    expect(old.targetIds).toEqual(['tgt_1', 'tgt_gone'])
    expect((await repo.plans.all()).map((p) => p.id).sort()).toEqual(
      ['plan_new', 'plan_old', 'plan_removed', 'plan_week'].sort()
    )
    // A run again keeps the path as the person changed it, and adds none.
    await repo.learningPaths.put({ ...old, hoursPerWeek: 8 })
    await plansToPaths(repo)
    expect(await repo.learningPaths.all()).toHaveLength(2)
    expect((await repo.learningPaths.get(old.id))?.hoursPerWeek).toBe(8)
  })

  it('leaves the newest plans as plans past the most paths', async () => {
    const many = Array.from({ length: MAX_LEARNING_PATHS + 2 }, (_, n) =>
      plan({ id: `plan_${String(n).padStart(2, '0')}`, createdAt: `2026-10-${String((n % 28) + 1).padStart(2, '0')}` })
    )
    const { rt, repo } = await store22(many)
    await migrateStore(repo, rt.store)
    expect(await repo.learningPaths.all()).toHaveLength(MAX_LEARNING_PATHS)
  })

  it('runs on a 2.2 backup file on restore, as it does on the store', async () => {
    const { repo } = await store22(PLANS)
    const file = { ...JSON.parse(await exportBackup(repo)), schema: 3 }
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, JSON.stringify(file))).toEqual({ ok: true })
    expect((await to.learningPaths.all()).map((p) => p.id).sort()).toEqual(['path_plan_new', 'path_plan_old'])
    expect(await to.plans.all()).toHaveLength(PLANS.length)
  })
})

describe('a path made from a chat card (#530)', () => {
  it('is the path a plan becomes, with its own id, no plan, and the ticks given', () => {
    const at = '2026-12-03T10:00:00.000Z'
    const p = pathFrom({ gap: 'Kubernetes', targetIds: ['t1'], weeks: 2, wording: ['Read the docs.'] }, ['Acme'], {
      id: 'path_x',
      at
    })
    expect(p).toMatchObject({ id: 'path_x', goal: 'Kubernetes', start: '2026-12-03', addedAt: at, updatedAt: at })
    expect(p.planId).toBeUndefined()
    expect(p.steps.map((s) => [s.week, s.text, s.hours, s.done])).toEqual([
      [1, 'Read the docs.', HOURS, false],
      [2, `${PLAN_DO} ${PLAN_WRITE}`, HOURS, false]
    ])
  })

  it('ticks one step, and finds the path a plan became', () => {
    const p = pathFrom({ gap: 'SQL', targetIds: [] }, [], { id: 'path_y', at: AT, planId: 'plan_1' })
    const next = tickStep(p, 's2', true, '2026-12-03T00:00:00.000Z')
    expect(next.steps.map((s) => s.done)).toEqual([false, true, false])
    expect(next.updatedAt).toBe('2026-12-03T00:00:00.000Z')
    expect(pathOfPlan([p], 'plan_1')).toBe(p)
    expect(pathOfPlan([p], 'plan_2')).toBeUndefined()
  })
})
