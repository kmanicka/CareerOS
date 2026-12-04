// The Skill coach's work, folded into the Career coach in 2.0 (docs/specs/chat.md, #164, #201, #304), through the whole
// app: routes, rail and canvas.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../../App'
import type { Repo } from '../../model/repo'
import { pathFromPlan } from '../../model/migrations/learning'
import type { Direction, EligibilityAnswer, FitRead, Plan, Rec, Requirement, Target } from '../../model/types'
import {
  AT,
  aCoachMessage,
  aConversation,
  aLearningPlan,
  fakeRuntime,
  seededRepo,
  type StoreData
} from '../../test/builders'
import { RECORDS, REQUIREMENTS, TARGET } from '../../test/fixtures/fitFixtures'

// Jordan's roles with fixed dates, so the years counted from them don't change as time passes.
const DATED: Rec[] = RECORDS.map((r) =>
  r.id === 'rec_pos_senior' && r.kind === 'position'
    ? { ...r, end: '2026-10' }
    : r.id === 'rec_pos_dash' && r.kind === 'position'
      ? { ...r, start: '2019-01' }
      : r
)
const FLOOR: Direction = { wants: '', limits: 'Nothing under $140k', skipped: false }
const ANSWERED: EligibilityAnswer[] = [
  { key: 'work-authorization', kind: 'work-authorization', asked: REQUIREMENTS[0].text, answer: 'yes', updatedAt: AT },
  { key: 'location:chicago, il (hybrid, 2 days in office)', kind: 'other', asked: 'x', answer: 'yes', updatedAt: AT }
]

const LEAD = 'Experience managing a team of product managers'
const PAYMENTS = 'Experience shipping payments or billing software'
const K8S = 'Kubernetes in production'
const SQL = 'Comfort with SQL and dashboards'
const ACME_TITLE = 'Acme · Senior Product Manager, Payments'

const acme: Target = {
  ...TARGET,
  addedAt: '2026-11-01T00:00:00.000Z',
  requirements: [...REQUIREMENTS, { id: 'req_lead', text: LEAD, tier: 'core', quote: 'q' }]
}
const req = (id: string, text: string, tier: Requirement['tier']): Requirement => ({ id, text, tier, quote: 'q' })
const globex: Target = {
  ...TARGET,
  id: 'tgt_globex',
  sourceId: 'src_globex',
  company: 'Globex',
  role: 'Platform Product Manager',
  location: 'Remote',
  status: 'Applied',
  addedAt: '2026-11-02T00:00:00.000Z',
  requirements: [
    req('g_loc', 'Must be based in Chicago', 'gate'),
    req('g_pay', PAYMENTS, 'core'),
    req('g_k8s', K8S, 'core'),
    req('g_lead', LEAD, 'core'),
    req('g_sql', SQL, 'listed')
  ]
}
const initech: Target = {
  ...TARGET,
  id: 'tgt_initech',
  sourceId: 'src_initech',
  company: 'Initech',
  role: 'Product Lead',
  contact: 'Priya',
  addedAt: '2026-11-03T00:00:00.000Z'
}
const item = (requirementId: string, result: FitRead['items'][number]['result'], recordIds: string[] = []) => ({
  requirementId,
  result,
  recordIds,
  note: 'n'
})
const acmeFit: FitRead = {
  id: 'fit_acme',
  targetId: acme.id,
  createdAt: AT,
  items: [
    item('req_gate', 'met'),
    item('req_years', 'met', ['rec_pos_senior']),
    item('req_payments', 'partly', ['rec_ach_pricing']),
    item('req_sql', 'new'),
    item('req_lead', 'new')
  ],
  gaps: ['req_lead', 'req_payments', 'req_sql'],
  verdict: 'apply-with-referral',
  reason: 'You have the product background, but nothing shows payments software.'
}
const globexFit: FitRead = {
  id: 'fit_globex',
  targetId: globex.id,
  createdAt: AT,
  items: [
    item('g_loc', 'new'),
    item('g_pay', 'new'),
    item('g_k8s', 'new'),
    item('g_lead', 'new'),
    item('g_sql', 'met', ['rec_skill_sql'])
  ],
  gaps: ['g_pay', 'g_k8s', 'g_lead'],
  verdict: 'apply-with-referral',
  reason: 'Some of this is new to you.'
}
const JOBS: StoreData = { targets: [acme, globex, initech], fitReads: [acmeFit, globexFit] }

beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})
afterEach(cleanup)

async function boot(hash: string, data: StoreData = JOBS): Promise<{ repo: Repo }> {
  location.hash = hash
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { records: DATED, ...data })
  await repo.setDirection(FLOOR)
  for (const a of ANSWERED) await repo.setAnswer(a)
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('navigation', { name: 'Main' })
  await screen.findByRole('log', { name: 'Conversation' })
  return { repo }
}

const log = () => screen.getByRole('log', { name: 'Conversation' })
const cards = (kind: string) =>
  within(log())
    .queryAllByText(kind, { selector: '.ui-card-kind' })
    .map((k) => k.closest('.ui-card') as HTMLElement)
const lastCard = (kind: string) => {
  const c = cards(kind).at(-1)
  if (!c) throw new Error(`No ${kind} card yet`)
  return c
}
const type = (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Message' })
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}
/** A new conversation, asked what to learn first: the Career coach answers with the gaps across jobs. */
async function askGaps(data?: StoreData): Promise<{ repo: Repo }> {
  const booted = await boot('#/c/new', data)
  type('What should I learn first?')
  return booted
}
const stored = async (repo: Repo) => {
  const head = (await repo.chats.list()).find((c) => c.topic.kind === 'topic')
  return head ? repo.chats.get(head.id) : null
}
/** The rows of the Gaps across jobs card: the gap, then its count, kind and action, in order. */
const gapRows = (c: HTMLElement) =>
  within(within(c).getByRole('list', { name: 'Gaps' }))
    .getAllByRole('listitem')
    .map((r) => r.textContent)

describe('one coach in 2.0 (#201)', () => {
  it('the Career coach answers what to learn itself, with the gaps across jobs and no hand-over', async () => {
    const { repo } = await boot('#/c/new')
    type('What should I learn first?')
    await waitFor(() => lastCard('Gaps across jobs'))
    expect(cards('Switch coach')).toHaveLength(0)
    expect(within(log()).queryByText(/Skill coach joined/)).toBeNull()
    const conv = await stored(repo)
    expect(conv?.coach).toBe('career')
    expect(conv?.messages.at(-1)).toMatchObject({ from: 'coach', coach: 'career' })
  })

  it('an open question that is not about learning still gets the honest reply, with no hand-over', async () => {
    await boot('#/c/new')
    type('Should I take the Acme offer?')
    expect(await within(log()).findByText(/these steps work here by hand/)).toBeTruthy()
    expect(cards('Switch coach')).toHaveLength(0)
  })

  it('"Plan for a gap" on a Fit read card leads with that job’s own gap, then the way in, from the same coach', async () => {
    await boot(`#/c/new?job=${acme.id}`)
    const fit = await waitFor(() => lastCard('Fit read'))
    fireEvent.click(within(fit).getByRole('button', { name: 'Plan for a gap' }))
    expect(await within(log()).findByText(/^For this job, the gap to start with is /)).toBeTruthy()
    await waitFor(() => lastCard('Gaps across jobs'))
    expect(within(log()).getByText(/The next step on this job is still to reach someone there\./)).toBeTruthy()
    expect(within(log()).queryByText(/Skill coach joined/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Skill coach/, expanded: false })).toBeNull()
  })
})

describe('the Skill coach, its own coach again in 2.1 (#352, #444)', () => {
  it('#/c/new?coach=skill starts a Skill coach conversation', async () => {
    const { repo } = await boot('#/c/new?coach=skill')
    expect(document.querySelector('.chat')?.getAttribute('data-coach')).toBe('skill')
    expect(cards('Gaps across jobs')).toHaveLength(0)
    type('What should I learn first?')
    await waitFor(() => lastCard('Gaps across jobs'))
    const conv = await stored(repo)
    expect(conv?.coach).toBe('skill')
    expect(
      conv?.messages.filter((m) => m.from === 'coach').every((m) => m.from === 'coach' && m.coach === 'skill')
    ).toBe(true)
  })

  it('a Skill coach conversation stored by 2.0 opens in its colour, and the Skill coach answers it', async () => {
    const old = aConversation({
      id: 'conv_skill',
      title: 'Learning',
      coach: 'skill',
      messages: [aCoachMessage(['Earlier words from the Skill coach.'], 'm1', 'skill')]
    })
    const { repo } = await boot('#/c/conv_skill', { ...JOBS, conversations: [old] })
    expect(await within(log()).findByText('Earlier words from the Skill coach.')).toBeTruthy()
    expect(document.querySelector('.chat')?.getAttribute('data-coach')).toBe('skill')
    type('What should I learn first?')
    await waitFor(() => lastCard('Gaps across jobs'))
    const conv = await repo.chats.get('conv_skill')
    expect(conv?.messages[0]).toMatchObject({ from: 'coach', coach: 'skill' })
    expect(conv?.messages.at(-1)).toMatchObject({ from: 'coach', coach: 'skill' })
  })
})

describe('gaps across jobs', () => {
  it('counts each gap across the jobs read, must-haves first, with its kind and the action that kind allows', async () => {
    await askGaps()
    const card = await waitFor(() => lastCard('Gaps across jobs'))
    expect(within(card).getByText('· 3 saved jobs')).toBeTruthy()
    expect(gapRows(card)).toEqual([
      `${LEAD}Must-have in 2 of 2 jobsLook at other rolesUsually learned in a role`,
      `${PAYMENTS}Must-have in 2 of 2 jobsDescribe it in my own wordsRelated work`,
      `${K8S}Must-have in 1 of 2 jobsMake a learning planLearnable in weeks`,
      `${SQL}Nice to have in 1 of 2 jobsMake a learning planLearnable in weeks`
    ])
    // Must-haves only the person can say (where they can be based) are never a gap; the unread job is said, not counted.
    expect(within(card).queryByText('Must be based in Chicago')).toBeNull()
    expect(within(card).getByText('1 saved job has no fit read yet, so it isn’t counted.')).toBeTruthy()
    // The coach's sentence about the person cites the related fact; the rest are general.
    expect(within(log()).getByText(/The nearest you have to one of their asks: Led the migration/)).toBeTruthy()
    expect(within(log()).getByText(new RegExp(`${LEAD} is a must-have in most of your jobs`))).toBeTruthy()
    expect(
      within(log()).getAllByRole('button', { name: 'Checked against 1 of your facts, 1 needs your OK' }).length
    ).toBeGreaterThan(0)
  })

  it('Look at other roles points at the target roles: the questions a fit read uses, and Jobs', async () => {
    await askGaps()
    const card = await waitFor(() => lastCard('Gaps across jobs'))
    fireEvent.click(within(card).getByRole('button', { name: `Look at other roles: ${LEAD}` }))
    await waitFor(() => lastCard('Questions for you'))
    expect(within(log()).getByText(/no course closes them/)).toBeTruthy()
    expect(within(log()).getByRole('button', { name: 'Open Jobs' })).toBeTruthy()
  })

  it('with no saved jobs, the coach says plainly that it needs them', async () => {
    await askGaps({})
    expect(await within(log()).findByText(/I work from your saved jobs, and there are none yet/)).toBeTruthy()
    expect(cards('Gaps across jobs')).toHaveLength(0)
  })

  it('with saved jobs but no fit reads, the card says the gaps come from fit reads', async () => {
    await askGaps({ targets: [acme] })
    const card = await waitFor(() => lastCard('Gaps across jobs'))
    expect(within(card).getByText('No fit reads yet')).toBeTruthy()
    expect(within(card).getByRole('button', { name: 'Open Jobs' })).toBeTruthy()
  })
})

describe('your words for related work', () => {
  it('saves the person’s words through the profile’s own path and checks, beside the fact they describe', async () => {
    const { repo } = await askGaps()
    const gaps = await waitFor(() => lastCard('Gaps across jobs'))
    fireEvent.click(within(gaps).getByRole('button', { name: `Describe it in my own words: ${PAYMENTS}` }))
    const card = await waitFor(() => lastCard('Your words'))
    expect(within(card).getAllByText(/Led the migration to usage-based pricing/).length).toBeGreaterThan(0)

    // A figure the fact doesn't have is refused by the profile's check, and nothing is saved.
    const box = within(card).getByRole('textbox', { name: 'In your words' })
    fireEvent.change(box, { target: { value: 'Moved 40 customers to usage-based billing' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save as my words' }))
    expect(await within(card).findByRole('alert')).toBeTruthy()
    expect((await repo.records.all()).some((r) => r.kind === 'achievement' && r.bridgeOf)).toBe(false)

    fireEvent.change(box, { target: { value: 'Moved the billing system to usage-based pricing' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save as my words' }))
    await within(log()).findByText('Saved as your words. A resume tailored for these roles can use them.')
    const mine = (await repo.records.all()).find((r) => r.kind === 'achievement' && r.bridgeOf === 'rec_ach_pricing')
    expect(mine).toMatchObject({
      text: 'Moved the billing system to usage-based pricing',
      prov: { review: 'confirmed' }
    })
    const done = lastCard('Your words')
    expect(within(done).getByText('Saved as your words')).toBeTruthy()
    expect(
      within(done).getByRole('button', {
        name: 'Edit your words in Details: Moved the billing system to usage-based pricing'
      })
    ).toBeTruthy()
    // The fact itself is kept as it is.
    expect((await repo.records.get('rec_ach_pricing'))?.kind === 'achievement').toBe(true)
  })

  it('Dismiss leaves the fact as it is and saves nothing', async () => {
    const { repo } = await askGaps()
    const gaps = await waitFor(() => lastCard('Gaps across jobs'))
    fireEvent.click(within(gaps).getByRole('button', { name: `Describe it in my own words: ${PAYMENTS}` }))
    const card = await waitFor(() => lastCard('Your words'))
    fireEvent.click(within(card).getByRole('button', { name: 'Dismiss' }))
    expect(await within(log()).findByText('Dismissed. Your fact stays as it is.')).toBeTruthy()
    expect((await repo.records.all()).some((r) => r.kind === 'achievement' && r.bridgeOf)).toBe(false)
  })
})

describe('a learning plan', () => {
  it('is made as a learning path: each week tied to the gap and its jobs, with a search step, and no course (#530)', async () => {
    const { repo } = await askGaps()
    const gaps = await waitFor(() => lastCard('Gaps across jobs'))
    fireEvent.click(within(gaps).getByRole('button', { name: `Make a learning plan: ${K8S}` }))
    const card = await waitFor(() => lastCard('Learning path'))
    expect(within(card).getByRole('heading', { name: K8S })).toBeTruthy()
    expect(within(card).getByText('For the jobs that ask for it: Globex.')).toBeTruthy()
    const steps = within(card).getAllByRole('checkbox')
    expect(steps).toHaveLength(3)
    const names = steps.map((s) => (s.closest('li') as HTMLElement).textContent ?? '')
    expect(names[0]).toMatch(new RegExp(`^Week 1\\. Read how Globex describes ${K8S}`))
    // The way in first (#211): who you know comes the week before applying.
    expect(names[0]).toContain('Meanwhile: ask Priya, the contact you added, about Initech.')
    expect(names[1]).toContain(`Meanwhile: apply to ${ACME_TITLE}.`)
    expect(names[2]).toContain('Meanwhile: follow up on Globex if you haven’t heard back.')
    expect(card.textContent).not.toMatch(/https?:|course|udemy|coursera/i)
    expect(within(log()).getByText(/I left out courses and links/)).toBeTruthy()
    expect(await repo.plans.all()).toEqual([])
    const [path] = await repo.learningPaths.all()
    expect(
      within(card)
        .getByRole('link', { name: `Open ${K8S} in Learn` })
        .getAttribute('href')
    ).toBe(`#/learn/${path.id}`)

    // A tick is saved on the path, and is there when the conversation is opened again.
    fireEvent.click(steps[0])
    await waitFor(async () => expect((await repo.learningPaths.get(path.id))?.steps[0].done).toBe(true))
    const id = (await stored(repo))?.id as string
    location.hash = '#/targets'
    await screen.findByRole('heading', { level: 1, name: 'Jobs' })
    location.hash = `#/c/${id}`
    const again = await waitFor(() => lastCard('Learning path'))
    expect((within(again).getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(true)
  })

  it('a plan card whose plan became a path shows the path, and its ticks go to the path (#530)', async () => {
    const plan = aLearningPlan({ id: 'plan_old', gap: SQL, targetIds: [globex.id], done: [0], madeIn: undefined })
    const path = pathFromPlan(plan as Plan & { kind: 'learning' }, ['Globex'])
    const conv = aConversation({
      id: 'c_old',
      messages: [
        aCoachMessage(['A plan.'], 'm1'),
        { ...aCoachMessage([], 'm2'), blocks: [{ kind: 'card', card: { type: 'plan', planId: plan.id } }] }
      ]
    })
    const { repo } = await boot('#/c/c_old', { ...JOBS, plans: [plan], learningPaths: [path], conversations: [conv] })
    const card = await waitFor(() => lastCard('Learning path'))
    expect(cards('Learning plan')).toHaveLength(0)
    const steps = within(card).getAllByRole('checkbox') as HTMLInputElement[]
    expect(steps.map((s) => s.checked)).toEqual([true, false, false])
    fireEvent.click(steps[1])
    await waitFor(async () => expect((await repo.learningPaths.get(path.id))?.steps[1].done).toBe(true))
    expect(await repo.plans.get(plan.id)).toMatchObject({ done: [0] })
  })

  it('a plan the person removed before 2.5 has no path: Undo brings it back as a plan, which opens in Details', async () => {
    // The format 4 migration makes a path of each learning plan the person kept, not of one they removed.
    const plan = aLearningPlan({ id: 'plan_old', gap: SQL, targetIds: [globex.id], removed: true, madeIn: undefined })
    const conv = aConversation({
      id: 'c_old',
      messages: [
        aCoachMessage(['A plan.'], 'm1'),
        { ...aCoachMessage([], 'm2'), blocks: [{ kind: 'card', card: { type: 'plan', planId: plan.id } }] }
      ]
    })
    const { repo } = await boot('#/c/c_old', { ...JOBS, plans: [plan], conversations: [conv] })
    expect(await within(log()).findByText('You removed this plan.')).toBeTruthy()
    expect(await repo.learningPaths.all()).toEqual([])
    fireEvent.click(within(log()).getByRole('button', { name: `Undo: bring back the plan for ${SQL}` }))
    const card = await waitFor(() => lastCard('Learning plan'))
    expect(within(card).getAllByRole('checkbox')).toHaveLength(3)
    fireEvent.click(within(card).getByRole('button', { name: 'Open the plan in Details' }))
    expect(await screen.findByRole('heading', { name: `Three weeks toward ${SQL}`, level: 2 })).toBeTruthy()
  })
})
