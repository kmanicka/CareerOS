// The Fit read card's questions about a gap (#295, PRD 9.7): the degree question and the roles that count toward years in
// a field, kept for one job, never sent to Claude; and a batch's questions asked once for several jobs (PRD 9.9).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import { App } from '../../App'
import type { Repo } from '../../model/repo'
import type { Direction, EligibilityAnswer, FitRead, Message, Rec, Requirement, Target } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { RECORDS, REQUIREMENTS, TARGET } from '../../test/fixtures/fitFixtures'
import type { MessageActions } from './actions'
import { QuestionsCard } from './JobCards'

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
const DEGREE: Requirement = {
  id: 'req_degree',
  text: "Bachelor's degree in business or a related field",
  tier: 'core',
  quote: 'q'
}
// "5 or more years in product management": a years requirement that names a field.
const YEARS = REQUIREMENTS[1]
const DEGREE_Q = 'Is your experience usually accepted in its place?'
const ROLES_Q = 'Which of your roles count toward this?'
const DEGREE_KEY = `degree:bachelor's degree in business or a related field@${TARGET.id}`
const YEARS_KEY = `years:5 or more years in product management@${TARGET.id}`

const acme = (): Target => ({ ...TARGET, requirements: [...REQUIREMENTS, DEGREE] })
const fitRead = (): FitRead => ({
  id: 'fit_1',
  targetId: TARGET.id,
  createdAt: AT,
  items: [
    { requirementId: 'req_gate', result: 'met', recordIds: [], note: 'You said you can meet this.' },
    { requirementId: 'req_years', result: 'partly', recordIds: ['rec_pos_senior'], note: 'n' },
    { requirementId: 'req_payments', result: 'transferable', recordIds: ['rec_ach_pricing'], note: 'n' },
    { requirementId: 'req_sql', result: 'met', recordIds: ['rec_skill_sql'], note: 'n' },
    { requirementId: 'req_degree', result: 'new', recordIds: [], note: 'n' }
  ],
  gaps: ['req_degree', 'req_years', 'req_payments'],
  verdict: 'apply-with-referral',
  reason: 'You have the product background, but nothing shows payments software.'
})

/** Claude's fit answer, with the fixture's requirement ids mapped to the job's own, in the order the prompt lists them. */
function fitAnswer(prompt: string) {
  const ids = [...prompt.matchAll(/^\[(req_[^\]]+)\] \(/gm)].map((m) => m[1])
  const map: Record<string, string> = Object.fromEntries(REQUIREMENTS.map((r, i) => [r.id, ids[i] ?? r.id]))
  const a = JSON.parse(JSON.stringify(answer)) as typeof answer
  return {
    ...a,
    items: a.items.map((i) => ({ ...i, requirementId: map[i.requirementId] })),
    gaps: a.gaps.map((g) => map[g])
  }
}

beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})
afterEach(cleanup)

async function boot(
  hash: string,
  o: { data?: StoreData; answers?: EligibilityAnswer[] } = {}
): Promise<{ repo: Repo; asked: Record<string, string[]> }> {
  location.hash = hash
  const rt = fakeRuntime({ ai: { assessFit: fitAnswer } })
  const repo = await seededRepo(rt, { records: DATED, ...o.data })
  await repo.setDirection(FLOOR)
  for (const a of [...ANSWERED, ...(o.answers ?? [])]) await repo.setAnswer(a)
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('navigation', { name: 'Main' })
  return { repo, asked: rt.asked }
}

const log = () => screen.getByRole('log', { name: 'Conversation' })
const fitCard = () =>
  waitFor(() => {
    const k = within(log()).queryAllByText('Fit read', { selector: '.ui-card-kind' }).at(-1)
    if (!k) throw new Error('No Fit read card yet')
    return k.closest('.ui-card') as HTMLElement
  })
const gapLabels = (fit: HTMLElement) =>
  within(within(fit).getByRole('list', { name: 'Gaps' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.ui-row-main > div')?.textContent)

describe('the degree question on the Fit read card (#245)', () => {
  it('asks Yes, No or Not sure; Yes takes it off the top gap for this job only, and the verdict stays', async () => {
    const { repo } = await boot(`#/c/new?job=${TARGET.id}`, {
      data: { targets: [acme()], fitReads: [fitRead()] }
    })
    const fit = await fitCard()
    expect(gapLabels(fit)[0]).toBe(DEGREE.text)
    const q = within(fit).getByRole('group', { name: DEGREE_Q })
    expect(
      within(q)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Yes', 'No', 'Not sure'])
    expect(within(q).getByText('Kept for this job only. It is never sent to Claude.')).toBeTruthy()

    fireEvent.click(within(q).getByRole('button', { name: `Yes: ${DEGREE_Q}` }))
    expect(await within(fit).findByText('You said your experience is accepted in its place.')).toBeTruthy()
    // No longer the top gap; still listed, with what the person said.
    expect(gapLabels(fit)).toEqual([YEARS.text, REQUIREMENTS[2].text, DEGREE.text])
    expect(within(fit).getByText('Apply, with a referral', { selector: '.ui-verdict' })).toBeTruthy()
    expect((await repo.answers()).find((a) => a.kind === 'degree')).toMatchObject({
      key: DEGREE_KEY,
      kind: 'degree',
      asked: DEGREE.text,
      answer: 'yes'
    })

    // Not sure: it stays a gap, first again.
    fireEvent.click(within(fit).getByRole('button', { name: `Change your answer: ${DEGREE_Q}` }))
    fireEvent.click(within(fit).getByRole('button', { name: `Not sure: ${DEGREE_Q}` }))
    expect(await within(fit).findByText('You said: Not sure.')).toBeTruthy()
    expect(gapLabels(fit)[0]).toBe(DEGREE.text)
    expect(within(fit).getByText('Apply, with a referral', { selector: '.ui-verdict' })).toBeTruthy()
  })

  it('No keeps it a gap', async () => {
    await boot(`#/c/new?job=${TARGET.id}`, { data: { targets: [acme()], fitReads: [fitRead()] } })
    const fit = await fitCard()
    fireEvent.click(within(fit).getByRole('button', { name: `No: ${DEGREE_Q}` }))
    expect(await within(fit).findByText('You said: No.')).toBeTruthy()
    expect(gapLabels(fit)[0]).toBe(DEGREE.text)
  })
})

describe('years in a field: which roles count (design decision 1)', () => {
  it('lists the person’s roles, counts only the ones picked, and keeps them for this job', async () => {
    const { repo } = await boot(`#/c/new?job=${TARGET.id}`, {
      data: { targets: [acme()], fitReads: [fitRead()] }
    })
    const fit = await fitCard()
    const q = within(fit).getByRole('group', { name: ROLES_Q })
    expect(
      within(q)
        .getAllByRole('checkbox')
        .map((c) => c.closest('label')?.textContent)
    ).toEqual([
      'Product Manager, Dashboards at Acme Analytics',
      'Product Manager, Growth at Northwind Labs',
      'Senior Product Manager, Monetization at Northwind Labs'
    ])
    const count = within(q).getByRole('button', { name: 'Count these roles' }) as HTMLButtonElement
    expect(count.disabled).toBe(true)
    fireEvent.click(within(q).getByLabelText('Senior Product Manager, Monetization at Northwind Labs'))
    fireEvent.click(within(q).getByLabelText('Product Manager, Growth at Northwind Labs'))
    fireEvent.click(count)
    // 2025-01 to 2026-10 and 2023-03 to 2024-12: 44 months.
    expect(await within(fit).findByText('3 years, from the roles you picked.')).toBeTruthy()
    expect((await repo.answers()).find((a) => a.kind === 'years')).toMatchObject({
      key: YEARS_KEY,
      kind: 'years',
      roles: ['rec_pos_senior', 'rec_pos_growth']
    })
  })
})

describe('these answers are the person’s', () => {
  it('never reach assessFit’s prompt', async () => {
    const mine: EligibilityAnswer[] = [
      { key: DEGREE_KEY, kind: 'degree', asked: DEGREE.text, answer: 'not-sure', updatedAt: AT },
      {
        key: YEARS_KEY,
        kind: 'years',
        asked: YEARS.text,
        answer: 'yes',
        roles: ['rec_pos_growth'],
        updatedAt: AT
      }
    ]
    const { asked } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, { data: { targets: [acme()] }, answers: mine })
    await waitFor(() => expect(asked.assessFit).toHaveLength(1))
    const prompt = asked.assessFit[0]
    for (const s of [DEGREE_KEY, YEARS_KEY, 'not-sure', 'Not sure', 'accepted in its place', 'roles you picked'])
      expect(prompt).not.toContain(s)
    expect(prompt).toContain(DEGREE.text)
  })
})

describe('a batch’s questions, asked once for several jobs (#244)', () => {
  const job = (id: string, company: string, location: string) =>
    aTarget({
      id,
      company,
      role: 'PM',
      location,
      requirements: [{ id: `${id}_auth`, text: 'Authorized to work in the US', tier: 'gate', quote: 'q' }]
    })
  const ts = [job('t1', 'Acme', 'Austin, TX (hybrid)'), job('t2', 'Globex', 'Austin, TX (hybrid)')]
  const t3 = job('t3', 'Initech', 'Denver, CO (on-site)')
  const msg = { id: 'm1', at: AT, from: 'coach', coach: 'career', blocks: [] } as Message
  const actions = (answers: EligibilityAnswer[] = []) =>
    ({
      targets: new Map([...ts, t3].map((t) => [t.id, t])),
      fits: new Map(),
      records: [],
      answers,
      direction: null,
      today: new Date('2026-11-28T12:00:00Z'),
      where: {},
      busy: false,
      onAnswer: vi.fn()
    }) as unknown as MessageActions
  const card = {
    targetId: 't1',
    targetIds: ['t1', 't2', 't3'],
    items: [
      { check: 'sponsor' as const, key: 'sponsorship' },
      { check: 'work' as const, key: 'work-authorization' },
      { check: 'place' as const, key: 'location:austin, tx (hybrid)' },
      { check: 'place' as const, key: 'location:denver, co (on-site)' }
    ]
  }

  it('names the jobs each question is for; one answer for several jobs is Yes or No', () => {
    const a = actions()
    render(<QuestionsCard msg={msg} card={card} a={a} />)
    expect(screen.getByText('Questions for these jobs')).toBeTruthy()
    const groups = screen.getAllByRole('group').filter((g) => g.classList.contains('chat-question'))
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual([
      'Will you need them to sponsor you?',
      'Are you authorized to work in the US?',
      'Acme lists this: Austin, TX (hybrid)',
      'Initech lists this: Denver, CO (on-site)'
    ])
    expect(within(groups[0]).getByText('For Acme, Globex and Initech.')).toBeTruthy()
    expect(within(groups[1]).getByText('For Acme, Globex and Initech.')).toBeTruthy()
    expect(within(groups[2]).getByText('For Acme and Globex.')).toBeTruthy()
    expect(within(groups[3]).getByText('For Initech.')).toBeTruthy()
    // "Yes, with adjustments" is for one job only.
    expect(within(groups[2]).queryByRole('button', { name: /^Yes, with adjustments/ })).toBeNull()
    expect(within(groups[3]).getByRole('button', { name: /^Yes, with adjustments/ })).toBeTruthy()
    fireEvent.click(within(groups[2]).getByRole('button', { name: 'Yes: Acme lists this: Austin, TX (hybrid)' }))
    expect(a.onAnswer).toHaveBeenCalledWith('m1', 't1', 'place', 'location:austin, tx (hybrid)', 'yes')
  })

  it('shows one answer on every job it names', () => {
    const said: EligibilityAnswer = {
      key: 'work-authorization',
      kind: 'work-authorization',
      asked: 'x',
      answer: 'yes',
      updatedAt: AT
    }
    render(<QuestionsCard msg={msg} card={card} a={actions([said])} />)
    const work = screen.getByRole('group', { name: 'Are you authorized to work in the US?' })
    expect(within(work).getByText('You said: Yes.')).toBeTruthy()
    expect(within(work).getByText('For Acme, Globex and Initech.')).toBeTruthy()
  })
})
