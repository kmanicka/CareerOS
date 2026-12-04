// The First 90 days plan (#361, docs/specs/plans.md): steps by month for a job the person accepted, from fixed
// templates, the job's requirements and its fit read; offered only for an accepted job, saved only from its card, ticks
// shared with Today; and once a job is Accepted the search steps stop, in learning plans and on Today.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { firstNinetySteps, latestAccepted } from '../../domain/firstNinety'
import type { FitRead, Plan, Target } from '../../model/types'
import { AT, aConversation, aCoachMessage, aLearningPlan, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { FIT, RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { TOOLS, startGroups, toolsFor } from '../../ai/tools'
import { CAREER_COACH } from '../coaches/career'
import { TodayScreen } from '../today'
import { BEFORE_YOU_START, PLANS, PLANS_ONGOING, STARTED } from '../today/copy'
import { createChatStore } from './chatStore'
import {
  FIRST_90_HANDOVER,
  FIRST_90_NOT_YET,
  FIRST_90_NOTE,
  FIRST_90_STEPS,
  OFFER_HELLO,
  first90Title,
  saveFirst90
} from './copy'
import { ninetyItems, planWeeks, weekPlans } from './plans'

afterEach(cleanup)

const ACCEPTED: Target = { ...TARGET, status: 'Accepted', statusSince: '2026-11-20' }
/** The fixture's read, with payments software found new: a gap. */
const READ: FitRead = {
  ...FIT,
  items: FIT.items.map((i) => (i.requirementId === 'req_payments' ? { ...i, result: 'new' as const } : i))
}
const GLOBEX = aTarget({ id: 'tgt_globex', company: 'Globex', role: 'Analyst', status: 'Applied', tier: 1 })

describe('the steps, by code (#361)', () => {
  it('groups fixed steps by month, naming the job’s own requirements: a gap, and a strength the confirmed facts meet', () => {
    const steps = firstNinetySteps(ACCEPTED, READ, RESUME_RECORDS)
    expect(steps.map((s) => `${s.month}:${s.id}`)).toEqual([
      '1:manager',
      '1:thanks',
      '1:basics',
      '1:one-to-one',
      '1:people',
      '1:deciders',
      '1:learn',
      '1:gap-who',
      '2:own',
      '2:strength',
      '2:small',
      '2:gap-do',
      '3:check-in',
      '3:record'
    ])
    expect(steps.find((s) => s.id === 'gap-who')?.about).toBe('Experience shipping payments or billing software')
    // Met by a confirmed fact; "5 or more years" asks for time in a role, so it is never named.
    expect(steps.find((s) => s.id === 'strength')?.about).toBe('Comfort with SQL and dashboards')
    expect(JSON.stringify(steps)).not.toMatch(/years|Legally|communication/)
    const items = ninetyItems(ACCEPTED, READ, RESUME_RECORDS)
    expect(items[0].label).toMatch(/^Month 1\. /)
    expect(items.at(-1)?.label).toMatch(/^Month 3\. /)
    expect(items.find((i) => i.id === 'gap-do')?.label).toBe(
      'Month 2. Do one small piece of work on this part of the job, and ask for feedback: “Experience shipping payments or billing software”.'
    )
    // The first week: what good looks like, in writing, with the first review; and thanks to the people who helped.
    expect(items[0].label).toMatch(/get it in writing.*first formal review/)
    expect(items.find((i) => i.id === 'thanks')?.label).toMatch(/where you landed, and thank them/)
  })
  it('a requirement met only by facts the person hasn’t confirmed is a gap', () => {
    // The fixture's read: payments software is transferable, from an achievement not confirmed yet.
    const steps = firstNinetySteps(ACCEPTED, FIT, RESUME_RECORDS)
    expect(steps.find((s) => s.id === 'gap-who')?.about).toBe('Experience shipping payments or billing software')
    expect(steps.find((s) => s.id === 'learn')?.about).toBeUndefined()
  })
  it('has no gap or strength steps without a fit read, and Claude’s checked wording replaces a step', () => {
    expect(firstNinetySteps(ACCEPTED, undefined, RESUME_RECORDS).map((s) => s.id)).toEqual([
      'manager',
      'thanks',
      'basics',
      'one-to-one',
      'people',
      'deciders',
      'learn',
      'own',
      'small',
      'check-in',
      'record'
    ])
    const items = ninetyItems(ACCEPTED, undefined, RESUME_RECORDS, { people: 'Have coffee with your new team.' })
    expect(items.find((i) => i.id === 'people')?.label).toBe('Month 1. Have coffee with your new team.')
    // With no read, the "see how" step names no requirement.
    expect(items.find((i) => i.id === 'learn')?.label).toBe(`Month 1. ${FIRST_90_STEPS.learnAny}`)
  })
  it('picks the job accepted most recently', () => {
    const older = { ...ACCEPTED, id: 'tgt_old', statusSince: '2026-01-01' }
    expect(latestAccepted([older, GLOBEX, ACCEPTED])?.id).toBe(ACCEPTED.id)
    expect(latestAccepted([GLOBEX])).toBeUndefined()
  })
})

describe('firstNinetyDays, the Career coach’s tool (#361)', () => {
  const ctx = (targets: Target[]) =>
    ({
      records: RESUME_RECORDS,
      sources: [],
      targets,
      fits: new Map([[TARGET.id, READ]]),
      answers: [],
      direction: null,
      contacts: [],
      breaks: [],
      resumes: [],
      plans: [],
      today: new Date(AT)
    }) as never
  it('offers a card only for an accepted job, and keeps only wording that passes the checks', async () => {
    expect(await TOOLS.firstNinetyDays.run(ctx([TARGET]), {})).toEqual({ card: 'none', refused: 'not-accepted' })
    expect(await TOOLS.firstNinetyDays.run(ctx([ACCEPTED, GLOBEX]), { targetId: GLOBEX.id })).toEqual({
      card: 'none',
      refused: 'not-accepted'
    })
    const out = (await TOOLS.firstNinetyDays.run(ctx([ACCEPTED]), {
      wording: {
        people: 'Meet the people you will work with most.',
        small: 'Take a course on Udemy.',
        own: 'Ship 3 features.',
        made: 'Up.'
      }
    })) as { card: string; targetId: string; wording?: Record<string, string> }
    expect(out).toMatchObject({ card: 'first-90', targetId: ACCEPTED.id })
    expect(out.wording).toEqual({ people: 'Meet the people you will work with most.' })
  })
  it('is offered only once a job is Accepted, and the First-week plan and the recruiter flags then are not', () => {
    const names = (type: 'topic' | 'job', started: boolean, fetching = false) =>
      toolsFor(type, {
        coach: CAREER_COACH.tools,
        started,
        fetching,
        groups: startGroups(type, CAREER_COACH.groups, { started, fetching })
      }).map((t) => t.name)
    for (const type of ['topic', 'job'] as const) {
      expect(names(type, false)).not.toContain('firstNinetyDays')
      expect(names(type, true)).toContain('firstNinetyDays')
      expect(names(type, true, true)).toContain('firstNinetyDays')
    }
    expect(names('topic', true)).not.toContain('firstWeekPlan')
    expect(names('job', true)).not.toContain('recruiterFlags')
    expect(names('job', true)).toContain('leaveOut')
  })
})

async function start(o: { coach?: 'career' | 'offer'; targets?: Target[]; job?: string; chat?: unknown[] } = {}) {
  const coach = o.coach ?? 'career'
  const rt = fakeRuntime({ ai: { route: { action: 'none' }, secondOpinion: { verdicts: [] } }, chat: o.chat } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    targets: o.targets ?? [ACCEPTED, GLOBEX],
    fitReads: [READ],
    conversations: [
      aConversation({
        id: 'c1',
        coach,
        ...(o.job ? { topic: { kind: 'job', targetId: o.job } } : {}),
        messages: [aCoachMessage([coach === 'offer' ? OFFER_HELLO : 'Hello.'], 'h', coach)]
      })
    ]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach, ...(o.chat ? { chat: true } : {}) })
  await store.getState().load()
  return { rt, repo, store }
}
const cardOf = (store: Awaited<ReturnType<typeof start>>['store']) => {
  const msg = store
    .getState()
    .conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === 'first-90'))
  const b = msg?.blocks.find((x) => x.kind === 'card' && x.card.type === 'first-90')
  return msg && b?.kind === 'card' && b.card.type === 'first-90' ? { msg, card: b.card } : null
}
const said = (store: Awaited<ReturnType<typeof start>>['store']) =>
  JSON.stringify(store.getState().conv!.messages.at(-1)?.blocks)

describe('the First 90 days card in a conversation (#361)', () => {
  it('appears only for an accepted job; asked with none, the coach says how and makes nothing', async () => {
    const none = await start({ targets: [TARGET, GLOBEX] })
    await none.store.getState().send([{ kind: 'words', text: 'What should my first 90 days look like?' }])
    expect(cardOf(none.store)).toBeNull()
    expect(said(none.store)).toContain(FIRST_90_NOT_YET)
    // In the conversation of a job not accepted, the same, even when another job is.
    const other = await start({ job: GLOBEX.id })
    await other.store.getState().send([{ kind: 'words', text: 'What should my first 90 days look like?' }])
    expect(cardOf(other.store)).toBeNull()

    const { store } = await start()
    await store.getState().send([{ kind: 'words', text: 'What should my first 90 days look like?' }])
    expect(cardOf(store)?.card).toEqual({ type: 'first-90', targetId: ACCEPTED.id })
  })
  it('saves nothing until Save this plan; then a tick is saved to the plan and logged', async () => {
    const { store, repo } = await start({ job: ACCEPTED.id })
    await store.getState().send([{ kind: 'words', text: 'Help me plan my first ninety days' }])
    const { msg } = cardOf(store)!
    expect(await repo.plans.all()).toEqual([])
    await store.getState().saveFirst90(msg.id)
    const [plan] = await repo.plans.all()
    expect(plan).toMatchObject({ kind: 'first-90', targetIds: [ACCEPTED.id], done: [], madeIn: { id: 'c1' } })
    expect(cardOf(store)?.card.planId).toBe(plan.id)
    await store.getState().setFirst90Step(msg.id, 'manager', true)
    expect(await repo.plans.get(plan.id)).toMatchObject({ done: ['manager'] })
    expect((await repo.activity.since()).some((e) => e.kind === 'plan-step-done')).toBe(true)
    // Saving again makes no second plan.
    await store.getState().saveFirst90(msg.id)
    expect(await repo.plans.all()).toHaveLength(1)
  })
  it('the Offer coach hands the first 90 days to the Career coach', async () => {
    const { store } = await start({ coach: 'offer' })
    await store.getState().send([{ kind: 'words', text: 'I accepted! What about my first 90 days?' }])
    expect(cardOf(store)).toBeNull()
    expect(said(store)).toContain(FIRST_90_HANDOVER)
    expect(said(store)).toContain('"type":"handover","to":"career"')
  })
  it('with chat on, the Career coach offers it through firstNinetyDays, with its wording checked', async () => {
    const { store, rt } = await start({
      chat: [
        [
          {
            toolCall: {
              name: 'firstNinetyDays',
              input: { wording: { people: 'Meet the people you will work with most.', small: 'Ship 3 things.' } }
            }
          }
        ],
        [{ text: 'Here is a plan to start from.' }]
      ]
    })
    await store.getState().send([{ kind: 'words', text: 'How do I get going in the role I accepted?' }])
    expect(rt.chatCalls[0].tools).toContain('firstNinetyDays')
    expect(rt.chatCalls[0].tools).not.toContain('firstWeekPlan')
    expect(cardOf(store)?.card).toEqual({
      type: 'first-90',
      targetId: ACCEPTED.id,
      wording: { people: 'Meet the people you will work with most.' }
    })
  })
})

describe('once a job is Accepted, the search steps stop (#361)', () => {
  it('a learning plan’s weeks have no Meanwhile step', () => {
    const plan = { gap: 'SQL', targetIds: [GLOBEX.id] }
    expect(planWeeks(plan, [GLOBEX]).weeks.every((w) => w.meanwhile)).toBe(true)
    expect(planWeeks(plan, [GLOBEX, ACCEPTED]).weeks.some((w) => w.meanwhile)).toBe(false)
  })

  const ninety: Plan = {
    id: 'plan_90',
    kind: 'first-90',
    targetIds: [ACCEPTED.id],
    done: ['manager'],
    madeIn: { id: 'c1', title: 'Getting started' },
    createdAt: AT,
    updatedAt: AT
  }
  it('lists the plan on Today with the same steps and ticks as the card', () => {
    const [wp] = weekPlans([ninety], [], {
      records: RESUME_RECORDS,
      sources: [],
      targets: [ACCEPTED],
      fits: new Map([[ACCEPTED.id, READ]])
    })
    expect(wp.title).toBe(first90Title('Acme'))
    expect(wp.items.map((i) => i.label)).toEqual(ninetyItems(ACCEPTED, READ, RESUME_RECORDS).map((i) => i.label))
    expect(wp.items.filter((i) => i.done).map((i) => i.id)).toEqual(['manager'])
  })

  async function openToday(targets: Target[], plans: Plan[] = []) {
    const rt = fakeRuntime({})
    const repo = await seededRepo(rt, { records: RESUME_RECORDS, targets, fitReads: [READ], plans })
    render(<TodayScreen repo={repo} today={() => new Date(2026, 10, 30, 9)} />)
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    return repo
  }
  it('Today shows the plan’s steps, ticks them into the same plan, and drops the search nudges', async () => {
    const applied = { ...GLOBEX, statusSince: '2026-11-01' }
    const repo = await openToday(
      [ACCEPTED, applied],
      [ninety, aLearningPlan({ id: 'plan_sql', targetIds: [GLOBEX.id], createdAt: '2026-10-01T00:00:00.000Z' })]
    )
    expect(await screen.findByText(STARTED)).toBeTruthy()
    // One quiet bridge line, with no counts or dates.
    expect(screen.getByText(BEFORE_YOU_START)).toBeTruthy()
    // A plan for months is not "this week's".
    expect(screen.queryByRole('region', { name: PLANS })).toBeNull()
    const plans = screen.getByRole('region', { name: PLANS_ONGOING })
    expect(within(plans).getByText(first90Title('Acme'))).toBeTruthy()
    expect(within(plans).queryByText(/Meanwhile/)).toBeNull()
    // No Coming up (the follow-up on Globex), no Your jobs.
    expect(screen.queryByRole('region', { name: 'Coming up' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Your jobs' })).toBeNull()
    expect(screen.queryByText(/Follow up with Globex/)).toBeNull()
    const step = within(plans).getByRole('checkbox', { name: /^Month 1\. See how the team/ })
    fireEvent.click(step)
    await screen.findByRole('checkbox', { name: /^Month 1\. See how the team/, checked: true })
    await expect.poll(async () => (await repo.plans.get('plan_90'))?.done).toEqual(['manager', 'learn'])
  })
  it('before a job is Accepted, Today keeps its search nudges and says nothing about it', async () => {
    await openToday([{ ...GLOBEX, statusSince: '2026-11-01' }])
    expect(await screen.findByRole('region', { name: 'Coming up' })).toBeTruthy()
    expect(screen.queryByText(STARTED)).toBeNull()
    expect(screen.queryByText(BEFORE_YOU_START)).toBeNull()
  })
})

describe('the card on screen (#361)', () => {
  it('shows the steps with no ticks and no count until saved, with a note that takes the pressure off', async () => {
    const { openChat } = await import('../../test/screens/chat')
    const conv = aConversation({
      id: 'c1',
      messages: [
        {
          id: 'm1',
          at: AT,
          from: 'coach',
          coach: 'career',
          blocks: [{ kind: 'card', card: { type: 'first-90', targetId: ACCEPTED.id } }]
        }
      ]
    })
    const { repo } = await openChat({
      id: 'c1',
      data: { records: RESUME_RECORDS, targets: [ACCEPTED], fitReads: [READ], conversations: [conv] }
    })
    const save = await screen.findByRole('button', { name: saveFirst90('Acme') })
    expect(screen.getByText(FIRST_90_NOTE)).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(document.body.textContent).not.toMatch(/\d+ of \d+/)
    fireEvent.click(save)
    expect(await screen.findAllByRole('checkbox')).toHaveLength(14)
    expect(await repo.plans.all()).toHaveLength(1)
  })
})
