// Today's sections, built from what is stored (docs/specs/today.md, #167): what's due, questions waiting, this week's
// plan, facts waiting and the job steps, and plan ticks that stay in step with the conversation.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Conversation, FirstWeekItem, Message, Plan, Target } from '../../model/types'
import {
  AT,
  aConversation,
  aFirstWeek,
  aLearningPlan,
  aRecord,
  aTarget,
  aProv,
  aSource,
  failPuts,
  fakeRuntime,
  seededRepo
} from '../../test/builders'
import type { StoreData } from '../../test/builders'
import { pathFromPlan } from '../../model/migrations/learning'
import { ChatScreen } from '../chat'
import { TodayScreen } from './index'

afterEach(cleanup)

const NOW = new Date(2026, 10, 26, 9)
const WORK = {
  id: 'req_work',
  text: 'Legally authorized to work in the United States',
  tier: 'gate' as const,
  quote: 'q'
}
const plansMessage = (): Message => ({
  id: 'msg_plan',
  at: AT,
  from: 'coach',
  coach: 'career',
  blocks: [
    { kind: 'card', card: { type: 'first-week', planId: 'plan_week' } },
    { kind: 'card', card: { type: 'plan', planId: 'plan_sql' } }
  ]
})
const madeIn = { id: 'conv_start', title: 'Getting started' }
const plansOf = (done: { week?: FirstWeekItem[]; plan?: number[] } = {}): Plan[] => [
  aFirstWeek({ id: 'plan_week', done: done.week ?? [], madeIn }),
  aLearningPlan({ id: 'plan_sql', targetIds: ['tgt_due'], done: done.plan ?? [], madeIn })
]
const conv = (over: Partial<Conversation> = {}) =>
  aConversation({ id: 'conv_start', title: 'Getting started', messages: [plansMessage()], ...over })

async function open(data: StoreData) {
  const rt = fakeRuntime({})
  const repo = await seededRepo(rt, data)
  render(<TodayScreen repo={repo} today={() => NOW} />)
  await screen.findByRole('heading', { level: 1, name: 'Today' })
  return { rt, repo }
}
const region = (name: string) => screen.getByRole('region', { name })

describe('the sections', () => {
  const targets: Target[] = [
    aTarget({ id: 'tgt_due', company: 'Acme', role: 'PM', status: 'Applied', statusSince: '2026-11-16' }),
    aTarget({ id: 'tgt_ask', company: 'Globex', role: 'GPM', requirements: [WORK] }),
    aTarget({
      id: 'tgt_step',
      company: 'Initech',
      role: 'Lead',
      tier: 1,
      nextStep: 'Send the note',
      nextStepBy: 'person'
    })
  ]
  const data: StoreData = {
    targets,
    records: [aRecord('skill', { id: 'rec_sql', name: 'SQL', prov: aProv('unreviewed') })],
    conversations: [conv()],
    plans: plansOf()
  }

  it('are shown in order, each from its own data', async () => {
    await open(data)
    await screen.findByRole('region', { name: 'Coming up' })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Coming up',
      'Only you can answer these',
      "This week's plan",
      'Facts to look at when you can',
      'Your jobs',
      'Done so far'
    ])
    expect(
      within(region('Coming up')).getByRole('link', { name: "Follow up with Acme if you haven't heard back" })
    ).toBeTruthy()
    expect(within(region('Only you can answer these')).getByText(/Work authorisation: Legally authorized/)).toBeTruthy()
    expect(
      within(region('Only you can answer these'))
        .getByRole('link', { name: 'Answer the questions for Globex · GPM' })
        .getAttribute('href')
    ).toBe('#/targets/tgt_ask')
    expect(
      within(region('Facts to look at when you can')).getByText('1 fact is waiting for you to confirm it.')
    ).toBeTruthy()
    expect(
      within(region('Facts to look at when you can')).getByRole('link', { name: 'Open Profile' }).getAttribute('href')
    ).toBe('#/profile')
    expect(within(region('Your jobs')).getByText('Send the note')).toBeTruthy()
  })

  it('opens the job conversation at the follow-up draft from "Draft the follow-up"', async () => {
    await open(data)
    const draft = await screen.findByRole('link', { name: 'Draft the follow-up for Acme · PM' })
    expect(draft.getAttribute('href')).toBe('#/c/new?job=tgt_due&then=follow-up')
  })

  it('asks no question for a job that is over, or one a failed deal-breaker already skips', async () => {
    await open({
      targets: [aTarget({ id: 'tgt_over', requirements: [WORK], status: 'Withdrawn' })],
      conversations: []
    })
    expect(await screen.findByText('Nothing needs you right now.')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Only you can answer these' })).toBeNull()
  })

  it('shows nothing in red: no problem or error styling when nothing failed', async () => {
    await open(data)
    await screen.findByRole('region', { name: 'Coming up' })
    expect(document.querySelector('.danger, .error, [role="alert"]')).toBeNull()
  })
})

describe("this week's plan", () => {
  it('lists the First-week plan and learning plans from the conversations, with their ticks', async () => {
    await open({
      targets: [aTarget({ id: 'tgt_due', company: 'Acme' })],
      conversations: [conv()],
      plans: plansOf({ week: ['tell'], plan: [1] })
    })
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    const boxes = within(week).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes).toHaveLength(7)
    // The first step is adding the resume (#207); "tell" is the second. "job" is ticked from the saved job (#294).
    expect(boxes.map((b) => b.checked)).toEqual([false, true, true, false, false, false, false])
    const plan = screen.getByRole('list', { name: 'Three weeks toward SQL' })
    expect((within(plan).getAllByRole('checkbox') as HTMLInputElement[]).map((b) => b.checked)).toEqual([
      false,
      true,
      false
    ])
    expect(
      screen.getByRole('link', { name: 'Open the conversation with This week, gently' }).getAttribute('href')
    ).toBe('#/c/conv_start')
  })

  it('leaves out a plan the person removed', async () => {
    await open({
      targets: [aTarget()],
      conversations: [conv()],
      plans: [aLearningPlan({ id: 'plan_sql', removed: true, madeIn })]
    })
    await screen.findByRole('region', { name: 'Your jobs' })
    expect(screen.queryByRole('list', { name: 'Three weeks toward SQL' })).toBeNull()
  })

  it('saves a tick to the plan, so the conversation shows it too', async () => {
    const { rt, repo } = await open({
      targets: [aTarget({ id: 'tgt_due' })],
      conversations: [conv()],
      plans: plansOf()
    })
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    fireEvent.click(within(week).getAllByRole('checkbox')[3])
    const plan = screen.getByRole('list', { name: 'Three weeks toward SQL' })
    fireEvent.click(within(plan).getAllByRole('checkbox')[0])
    await waitFor(async () => {
      expect((await repo.plans.get('plan_week'))?.done).toEqual(['dates'])
      expect((await repo.plans.get('plan_sql'))?.done).toEqual([0])
      expect((await repo.activity.since()).map((e) => [e.kind, e.ref.id, e.ref.part])).toEqual([
        ['plan-step-done', 'plan_week', 'dates'],
        ['plan-step-done', 'plan_sql', '0']
      ])
    })
    cleanup()
    render(<ChatScreen repo={repo} rt={rt} id="conv_start" />)
    const inChat = await screen.findByRole('list', { name: 'First-week plan' })
    expect((within(inChat).getAllByRole('checkbox')[3] as HTMLInputElement).checked).toBe(true)
    expect(
      (
        within(screen.getByRole('list', { name: 'Learning plan steps' })).getAllByRole(
          'checkbox'
        )[0] as HTMLInputElement
      ).checked
    ).toBe(true)
  })

  it('shows a tick made in the conversation', async () => {
    const rt = fakeRuntime({})
    const repo = await seededRepo(rt, {
      targets: [aTarget({ id: 'tgt_due' })],
      conversations: [conv()],
      plans: plansOf()
    })
    render(<ChatScreen repo={repo} rt={rt} id="conv_start" />)
    const inChat = await screen.findByRole('list', { name: 'First-week plan' })
    fireEvent.click(within(inChat).getAllByRole('checkbox')[1])
    await waitFor(async () => expect((await repo.plans.get('plan_week'))?.done).toEqual(['tell']))
    cleanup()
    render(<TodayScreen repo={repo} today={() => NOW} />)
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    expect((within(week).getAllByRole('checkbox')[1] as HTMLInputElement).checked).toBe(true)
  })

  it('ticks the First-week items the data shows done, with why, and the US money line (#294, #505)', async () => {
    const rt = fakeRuntime({})
    const role = aRecord('position', { id: 'rec_role', title: 'PM', organization: 'Northwind Labs', start: '2022-01' })
    const wins = ['a', 'b', 'c'].map((n) =>
      aRecord('achievement', { id: `rec_win_${n}`, positionId: 'rec_role', text: `Win ${n}` })
    )
    const repo = await seededRepo(rt, {
      records: [role, ...wins],
      sources: [aSource({ id: 'src_li', kind: 'linkedin', name: 'LinkedIn' })],
      targets: [aTarget({ id: 'tgt_due' })],
      conversations: [conv()],
      plans: plansOf()
    })
    render(<TodayScreen repo={repo} today={() => NOW} />)
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    const boxes = within(week).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([true, false, true, false, false, true, false])
    expect(boxes.map((b) => b.disabled)).toEqual([true, false, true, false, false, true, false])
    expect(within(week).getByText('Your LinkedIn profile is in your profile.')).toBeTruthy()
    expect(within(week).getByText("You've saved a job.")).toBeTruthy()
    expect(within(week).getByText('Your profile has three achievements at Northwind Labs.')).toBeTruthy()
    expect(boxes[4].labels?.[0].textContent).toBe(
      'If money is a worry, look up unemployment insurance in your state. Each state runs its own and says who can claim. If your health cover ends, ask HR about COBRA.'
    )
  })

  it('still shows a plan stored before the money item, with it unticked', async () => {
    await open({
      conversations: [conv()],
      plans: [aFirstWeek({ id: 'plan_week', done: ['tell', 'dates', 'break'], madeIn })]
    })
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    const boxes = within(week).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([false, true, false, true, false, false, true])
    // The US money line (#505).
    expect(boxes[4].labels?.[0].textContent).toMatch(/^If money is a worry, look up unemployment insurance/)
  })

  it('puts a tick back and says so when it does not save', async () => {
    const { rt } = await open({ targets: [aTarget({ id: 'tgt_due' })], conversations: [conv()], plans: plansOf() })
    const week = await screen.findByRole('list', { name: 'This week, gently' })
    failPuts(rt)
    fireEvent.click(within(week).getAllByRole('checkbox')[1])
    expect(await screen.findByText("That didn't save. Check your connection and try again.")).toBeTruthy()
    expect((within(week).getAllByRole('checkbox')[1] as HTMLInputElement).checked).toBe(false)
  })
})

describe('a learning path on Today (#530)', () => {
  const plan = aLearningPlan({ id: 'plan_sql', gap: 'SQL', targetIds: ['tgt_a'], done: [0], madeIn })
  const path = pathFromPlan(plan as Plan & { kind: 'learning' }, ['Acme'])
  const data: StoreData = {
    targets: [aTarget({ id: 'tgt_a', company: 'Acme', role: 'PM' })],
    conversations: [conv({ messages: [] })],
    plans: [plan],
    learningPaths: [{ ...path, start: '2026-11-16' }]
  }

  it('shows the path a plan became, with this week’s steps and its search step, and not the plan', async () => {
    await open(data)
    const plans = region("This week's plan")
    expect(within(plans).queryByText('Learning plan')).toBeNull()
    expect(within(plans).getByText('Learning path')).toBeTruthy()
    expect(within(plans).getByRole('heading', { name: 'SQL' })).toBeTruthy()
    // Started Nov 16, so Nov 26 is week 2.
    expect(within(plans).getByText('Week 2 of the path, in Learn')).toBeTruthy()
    const boxes = within(plans).getAllByRole('checkbox')
    expect(boxes).toHaveLength(1)
    expect((boxes[0].closest('li') as HTMLElement).textContent).toMatch(/^Week 2\. .*apply to Acme · PM\.$/)
    expect(within(plans).getByRole('link', { name: 'Open the path SQL' }).getAttribute('href')).toBe(
      `#/learn/${path.id}`
    )
  })

  it('a tick is saved on the path, the same change as in Learn', async () => {
    const { repo } = await open(data)
    fireEvent.click(within(region("This week's plan")).getByRole('checkbox'))
    await waitFor(async () => expect((await repo.learningPaths.get(path.id))?.steps[1].done).toBe(true))
    expect((await repo.plans.get('plan_sql')) as Plan).toMatchObject({ done: [0] })
  })
})
