// What to learn next (#532, PRD v2.5 8.3, docs/design/2.5/learn.html frames 1 and 7): code ranks the topics and draws
// their reasons; Claude writes a checked why for the three shown; Make a path saves a path; Not now puts one aside.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError } from '../../ai/errors'
import type { FitRead, Status, Target } from '../../model/types'
import { AT, aPath, aRecord, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LearnScreen } from './index'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const TODAY = new Date(2026, 11, 3, 15, 0)
type Req = [string, string, Target['requirements'][number]['tier'], FitRead['items'][number]['result']]
function job(id: string, company: string, status: Status, reqs: Req[]): [Target, FitRead] {
  return [
    aTarget({
      id,
      company,
      status,
      addedAt: `${AT}${id}`,
      requirements: reqs.map(([rid, text, tier]) => ({ id: rid, text, tier, quote: 'q' }))
    }),
    {
      id: `fit_${id}`,
      targetId: id,
      createdAt: AT,
      items: reqs.map(([requirementId, , , result]) => ({ requirementId, result, recordIds: [], note: 'n' })),
      gaps: [],
      verdict: 'apply',
      reason: 'r'
    }
  ]
}
const JOBS = [
  job('tgt_stripe', 'Stripe', 'Interviewing', [
    ['s1', 'Kubernetes', 'core', 'new'],
    ['s2', 'Terraform', 'listed', 'new']
  ]),
  job('tgt_dd', 'Datadog', 'Applied', [
    ['d1', 'Kubernetes', 'core', 'new'],
    ['d2', 'GraphQL', 'core', 'partly'],
    ['d3', 'Rust', 'listed', 'new']
  ]),
  job('tgt_snow', 'Snowflake', 'To apply', [
    ['n1', 'GraphQL', 'core', 'partly'],
    ['n2', 'Terraform', 'listed', 'partly']
  ])
]
const FACT = aRecord('achievement', { id: 'rec_1', text: 'Cut checkout latency at Globex by a third' })

async function open(ai?: unknown, extra: Parameters<typeof seededRepo>[1] = {}) {
  const rt = fakeRuntime(ai === undefined ? {} : { ai: { explainTopics: ai as never } })
  const repo = await seededRepo(rt, {
    targets: JOBS.map(([t]) => t),
    fitReads: JOBS.map(([, f]) => f),
    records: [FACT],
    ...extra
  })
  const view = renderWithStore({ rt, repo }, ({ repo, rt }) => <LearnScreen repo={repo} rt={rt} today={() => TODAY} />)
  const card = await screen.findByRole('group', { name: 'What to learn next' })
  return { ...view, rt, repo, card }
}
const titles = (card: HTMLElement) =>
  within(card)
    .getAllByRole('heading', { level: 3 })
    .map((h) => h.textContent)

describe('What to learn next', () => {
  it('shows code’s top three with their reasons, and Claude’s checked why under each', async () => {
    const { card, rt } = await open({
      topics: [
        { key: 'graphql', why: 'Take the Udemy course on it.' },
        { key: 'kubernetes', why: 'Stripe and Datadog both list it as a must-have, and Stripe is the nearest.' }
      ]
    })
    await within(card).findByText('Stripe and Datadog both list it as a must-have, and Stripe is the nearest.')
    expect(titles(card)).toEqual(['Kubernetes', 'GraphQL', 'Terraform'])
    const [k8s, gql] = within(card).getAllByRole('listitem')
    expect(within(k8s).getByText('Must-have in 2 of 3, with Stripe at Interviewing')).toBeTruthy()
    expect(within(k8s).getByText('New to you in 2 fit reads')).toBeTruthy()
    expect(within(k8s).getByText('About 15 hours: 3 weeks at 5 a week')).toBeTruthy()
    expect(within(k8s).getByText('Learnable in weeks')).toBeTruthy()
    expect(within(gql).getByText('Partly met in 2 fit reads')).toBeTruthy()
    expect(within(gql).getByText('About 10 hours: 2 weeks at 5 a week')).toBeTruthy()
    // A why that names a course is dropped; code's reasons stay.
    expect(within(card).queryByText(/Udemy/)).toBeNull()
    expect(
      within(card).getByText(
        'Ranked from your 3 saved jobs: how many ask for it (a job at Interviewing counts more), how big the gap is, and how long it takes at 5 hours a week.'
      )
    ).toBeTruthy()
    expect(
      within(card).getByText('Code ranked these from your jobs’ fit reads. Claude wrote the why, then code checked it.')
    ).toBeTruthy()
    // Claude is asked about the three shown, as data, and never sees the person's facts.
    const sent = rt.asked.explainTopics.join('\n')
    expect(sent).toContain(
      '[kubernetes] Kubernetes; asked by: Datadog (Applied; must-have; new), Stripe (Interviewing; must-have; new)'
    )
    expect(sent).not.toContain('Rust')
    expect(sent).not.toMatch(/Globex|latency/)
  })

  it('without Claude, shows code’s ranking and reasons, and says why', async () => {
    const { card } = await open(new AiError('unavailable', undefined, 'signed-out'))
    await within(card).findByText(
      "Claude isn't available because you’re not signed in to Claude. They're ranked by code, with its reasons."
    )
    expect(titles(card)).toEqual(['Kubernetes', 'GraphQL', 'Terraform'])
    expect(within(card).getByText('Code ranked these from your jobs’ fit reads, and wrote the reasons.')).toBeTruthy()
  })

  it('Make a path saves a learning path for the topic and opens it', async () => {
    const { card, repo } = await open(new AiError('failed'))
    fireEvent.click(await within(card).findByRole('button', { name: 'Make a path for Kubernetes' }))
    await waitFor(() => expect(location.hash).toMatch(/^#\/learn\/path_/))
    const [path] = await repo.learningPaths.all()
    expect(path).toMatchObject({ goal: 'Kubernetes', gap: 'Kubernetes', targetIds: ['tgt_dd', 'tgt_stripe'] })
    expect(path.steps).toHaveLength(3)
    expect(path.steps[0].text).toBe(
      'Read how Datadog and Stripe describe Kubernetes, and write down the tasks it covers.'
    )
    expect(location.hash).toBe(`#/learn/${path.id}`)
    // Back on Learn, the topic is the path in progress.
    await within(card).findByText('Path in progress')
    expect(within(card).getByRole('link', { name: 'Open the path' }).getAttribute('href')).toBe(`#/learn/${path.id}`)
  })

  it('Not now puts a topic aside and the next one takes its place, with focus on it', async () => {
    const { card } = await open(new AiError('failed'))
    fireEvent.click(await within(card).findByRole('button', { name: 'Not now: Kubernetes' }))
    await waitFor(() => expect(titles(card)).toEqual(['GraphQL', 'Terraform', 'Rust']))
    await waitFor(() =>
      expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Make a path for GraphQL' }))
    )
  })

  it('shows a path in progress with its hours left, and no topic for a path that is done', async () => {
    const going = aPath({
      id: 'path_k8s',
      gap: 'Kubernetes',
      hoursPerWeek: 6,
      steps: [
        { id: 's1', text: 'a', hours: 6, week: 1, done: true },
        { id: 's2', text: 'b', hours: 6, week: 2, done: false }
      ]
    })
    const done = aPath({
      id: 'path_gql',
      gap: 'GraphQL',
      steps: [{ id: 's1', text: 'a', hours: 5, week: 1, done: true }]
    })
    const { card } = await open(new AiError('failed'), { learningPaths: [going, done] })
    expect(titles(card)).toEqual(['Kubernetes', 'Terraform', 'Rust'])
    const [k8s] = within(card).getAllByRole('listitem')
    expect(within(k8s).getByText('Path in progress')).toBeTruthy()
    expect(within(k8s).getByText('About 6 hours left: 1 week at 6 a week')).toBeTruthy()
    expect(within(k8s).queryByRole('button', { name: 'Not now: Kubernetes' })).toBeNull()
  })
})
