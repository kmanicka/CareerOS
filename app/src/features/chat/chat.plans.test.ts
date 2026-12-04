// Learning plans as a chat tool (#341): 2 to 6 weeks, each with a search step; Claude may word a step, never a course,
// a provider, a link or a figure; a gap usually learned in a role gets no plan.
import { describe, expect, it } from 'vitest'
import { savePlan } from '../../ai/tools/savePlan'
import type { ToolContext } from '../../ai/tools'
import { checkPlanStep } from '../../honesty/planWording'
import type { FitRead, Plan, Target } from '../../model/types'
import { AT, aConversation, aCoachMessage, aLearningPlan, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { pathFromPlan } from '../../model/migrations/learning'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, PLAN_DO_MORE } from './copy'
import { keepsSearching, pathItems, planWeeks, weekPlans } from './plans'
import { planSteps } from './skill'

const SQL = 'Experience with SQL and dashboards'
const LEAD = 'Experience managing a team of product managers'
const JOB: Target = {
  ...TARGET,
  requirements: [
    { id: 'req_sql', text: SQL, tier: 'core', quote: 'q' },
    { id: 'req_lead', text: LEAD, tier: 'core', quote: 'q' }
  ]
}
const FIT: FitRead = {
  id: 'fit_x',
  targetId: JOB.id,
  createdAt: AT,
  gaps: [],
  verdict: 'apply',
  reason: 'r',
  items: [
    { requirementId: 'req_sql', result: 'new', recordIds: [], note: '' },
    { requirementId: 'req_lead', result: 'new', recordIds: [], note: '' }
  ]
} as unknown as FitRead
const ctx = (): ToolContext =>
  ({
    records: RESUME_RECORDS,
    sources: [],
    targets: [JOB],
    fits: new Map([[JOB.id, FIT]]),
    answers: [],
    direction: null,
    contacts: [],
    breaks: [],
    resumes: [],
    plans: [],
    today: new Date(),
    where: {}
  }) as ToolContext

describe('a plan’s weeks', () => {
  it('runs 2 to 6 weeks, and every week has a search step', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const { weeks } = planWeeks({ gap: SQL, targetIds: [JOB.id], weeks: n }, [JOB])
      expect(weeks).toHaveLength(n)
      expect(keepsSearching(weeks)).toBe(true)
    }
    expect(planSteps(SQL, ['Acme'], 5).filter((s) => s === PLAN_DO_MORE)).toHaveLength(2)
  })

  it('a plan with a week that has no search step fails its check', () => {
    expect(keepsSearching([{ meanwhile: 'apply to Acme.' }, { meanwhile: '' }])).toBe(false)
  })

  it('a week Claude worded uses that wording; the rest keep the fixed step', () => {
    const { weeks } = planWeeks(
      { gap: SQL, targetIds: [JOB.id], weeks: 3, wording: [null, 'Build a small dashboard.', null] },
      [JOB]
    )
    expect(weeks[1].step).toBe('Week 2. Build a small dashboard.')
    expect(weeks[0].step).toContain('Read how Acme')
  })
})

describe('Claude’s wording of a step', () => {
  it('drops a course provider, a course, a link or a figure', () => {
    expect(checkPlanStep('Take the Coursera SQL course.', RESUME_RECORDS)).toBeNull()
    expect(checkPlanStep('Work through https://sqlbolt.com in an evening.', RESUME_RECORDS)).toBeNull()
    expect(checkPlanStep('Spend 10 hours on joins.', RESUME_RECORDS)).toBeNull()
    expect(checkPlanStep('Write a few queries against a public dataset.', RESUME_RECORDS)).toBe(
      'Write a few queries against a public dataset.'
    )
    // A step that names one of the person's own skills is held to the line rules, figures in words included.
    expect(checkPlanStep('Read three postings for the SQL they ask.', RESUME_RECORDS)).toBeNull()
  })
})

describe('the savePlan tool', () => {
  it('a gap usually learned in a role gets no plan; "What roles fit my background?" is offered instead', () => {
    expect(savePlan.run(ctx(), { gap: LEAD, targetIds: [JOB.id] })).toMatchObject({ card: 'offer', reply: 'roles-fit' })
  })

  it('a learnable gap gets a plan: weeks kept to 2 to 6, wording checked week by week', async () => {
    const out = (await savePlan.run(ctx(), {
      gap: SQL,
      targetIds: [JOB.id, 'tgt_gone'],
      weeks: 9,
      wording: ['Read the postings for the SQL they ask.', 'Take the Udemy SQL bootcamp.']
    })) as { wording?: unknown }
    expect(out).toMatchObject({ card: 'plan', kind: 'learning', gap: SQL, targetIds: [JOB.id], weeks: 6 })
    expect(out.wording).toEqual(['Read the postings for the SQL they ask.', null])
  })
})

describe('a plan made in a conversation', () => {
  it('is saved as a learning path, not a plan, and Today shows the same steps as the card (#530)', async () => {
    const rt = fakeRuntime({
      chat: [
        [{ toolCall: { name: 'useTools', input: { group: 'learn' } } }],
        [{ toolCall: { name: 'savePlan', input: { gap: SQL, targetIds: [JOB.id], weeks: 4 } } }],
        [{ text: 'Here is a four-week plan.' }]
      ]
    } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      targets: [JOB],
      fitReads: [FIT],
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'make me a four-week plan for the sql gap' }])
    expect(await repo.plans.all()).toEqual([])
    const [path] = await repo.learningPaths.all()
    expect(path).toMatchObject({ goal: SQL, gap: SQL, targetIds: [JOB.id], hoursPerWeek: 5 })
    expect(path.steps).toHaveLength(4)
    const card = (await repo.chats.get('c1'))!.messages
      .flatMap((m) => m.blocks)
      .find((b) => b.kind === 'card' && b.card.type === 'path')
    expect(card).toEqual({ kind: 'card', card: { type: 'path', pathId: path.id } })
    // The same weeks and search steps the plan had.
    const plan = { gap: SQL, targetIds: [JOB.id], weeks: 4 }
    expect(pathItems(path, [JOB]).map((i) => i.label)).toEqual(planWeeks(plan, [JOB]).weeks.map((w) => w.step))
    expect(pathItems(path, [JOB]).every((i) => i.meanwhile)).toBe(true)
    // A tick from the card is saved on the path.
    await store.getState().setPathStep(path.id, 's2', true)
    expect((await repo.learningPaths.get(path.id))?.steps[1].done).toBe(true)
  })

  it('a learning plan that became a path shows as its path, not as a plan (#530)', () => {
    const plan = aLearningPlan({ id: 'plan_1', gap: SQL, targetIds: [JOB.id] }) as Plan & { kind: 'learning' }
    const data = { records: RESUME_RECORDS, sources: [], targets: [JOB] }
    expect(weekPlans([plan], [], data)).toHaveLength(1)
    const path = pathFromPlan(plan, [JOB.company])
    expect(weekPlans([plan], [], { ...data, paths: [path] })).toEqual([])
  })

  it('an older plan with no length still shows three weeks', () => {
    const old = aLearningPlan({ gap: SQL, targetIds: [JOB.id], done: [1] }) as Plan & { kind: 'learning' }
    expect(planWeeks(old, [JOB]).weeks).toHaveLength(3)
  })
})
