// What to learn next, ranked by code (PRD v2.5 8.3, #532): jobs asking weighted by stage, the gap's size and the time
// to learn at the person's hours a week; role gaps never; a path in progress counts its hours left.
import { describe, expect, it } from 'vitest'
import { properTerms, wordsOf } from '../honesty/checks'
import type { FitRead, LearningPath, Status, Target } from '../model/types'
import { AT, aPath, aTarget } from '../test/builders'
import { gapsAcross } from './gaps'
import { hoursPerWeekOf, learnNext, topicsSeen } from './learnNext'

const TODAY = '2026-12-03'
type Req = [string, string, Target['requirements'][number]['tier'], FitRead['items'][number]['result']]
const job = (id: string, company: string, status: Status, reqs: Req[]) => ({
  target: aTarget({
    id,
    company,
    status,
    addedAt: `${AT}${id}`,
    requirements: reqs.map(([rid, text, tier]) => ({ id: rid, text, tier, quote: 'q' }))
  }),
  fit: {
    id: `fit_${id}`,
    targetId: id,
    createdAt: AT,
    items: reqs.map(([requirementId, , , result]) => ({ requirementId, result, recordIds: [], note: 'n' })),
    gaps: [],
    verdict: 'apply',
    reason: 'r'
  } as FitRead
})

function rank(jobs: ReturnType<typeof job>[], paths: LearningPath[] = [], hoursPerWeek = 5) {
  const targets = jobs.map((j) => j.target)
  const fits = new Map(jobs.map((j) => [j.target.id, j.fit]))
  const { gaps } = gapsAcross({ targets, fits, records: [], answers: [], read: { wordsOf, properTerms } })
  return learnNext({ gaps, targets, fits, paths, hoursPerWeek, today: TODAY })
}

describe('what to learn next', () => {
  it('ranks by jobs asking (a must-have and a near stage count more), gap size, then the time to learn', () => {
    const topics = rank([
      job('a', 'Stripe', 'Interviewing', [
        ['a1', 'Kubernetes', 'core', 'new'],
        ['a2', 'Terraform', 'listed', 'new']
      ]),
      job('b', 'Datadog', 'Applied', [
        ['b1', 'Terraform', 'listed', 'new'],
        ['b2', 'GraphQL', 'core', 'partly']
      ]),
      job('c', 'Snowflake', 'To apply', [['c1', 'GraphQL', 'core', 'partly']])
    ])
    expect(topics.map((t) => t.text)).toEqual(['Kubernetes', 'GraphQL', 'Terraform'])
    const [k8s, gql] = topics
    // Kubernetes: one must-have at Interviewing (2 × 2), new (2), 15 hours at 5 a week.
    expect(k8s).toMatchObject({ of: 3, hours: 15, weeks: 3, planWeeks: 3 })
    expect(k8s.askers).toEqual([{ targetId: 'a', must: true, fresh: true, near: true }])
    // GraphQL: partly met everywhere, so a two-week plan.
    expect(gql).toMatchObject({ hours: 10, weeks: 2, planWeeks: 2 })
    expect(gql.askers.map((a) => a.fresh)).toEqual([false, false])
  })

  it('leaves out what needs time in a role, closed jobs, and a gap whose path is done', () => {
    const jobs = [
      job('a', 'Stripe', 'Applied', [
        ['a1', '5+ years of people management', 'core', 'new'],
        ['a2', 'Kubernetes', 'core', 'new'],
        ['a3', 'Go', 'core', 'new']
      ]),
      job('b', 'Plaid', 'Rejected', [['b1', 'Rust', 'core', 'new']])
    ]
    const done = aPath({ id: 'p1', gap: 'Go', steps: [{ id: 's1', text: 'x', hours: 5, week: 1, done: true }] })
    const topics = rank(jobs, [done])
    expect(topics.map((t) => t.text)).toEqual(['Kubernetes'])
    expect(topics[0].of).toBe(1)
  })

  it('counts a path in progress by its hours left at the person’s hours a week, and links it', () => {
    const path = aPath({
      id: 'p_k8s',
      gap: 'kubernetes.',
      hoursPerWeek: 6,
      steps: [
        { id: 's1', text: 'a', hours: 6, week: 1, done: true },
        { id: 's2', text: 'b', hours: 6, week: 2, done: false },
        { id: 's3', text: 'c', hours: 6, week: 3, done: false }
      ]
    })
    const [t] = rank([job('a', 'Stripe', 'Applied', [['a1', 'Kubernetes', 'core', 'new']])], [path], 6)
    expect(t).toMatchObject({ pathId: 'p_k8s', hours: 12, weeks: 2 })
  })

  it('takes the hours a week from the newest path in progress, else the default', () => {
    expect(hoursPerWeekOf([])).toBe(5)
    const old = aPath({ id: 'old', hoursPerWeek: 3, addedAt: '2026-10-01T00:00:00.000Z' })
    const recent = aPath({ id: 'new', hoursPerWeek: 8, addedAt: '2026-11-20T00:00:00.000Z' })
    expect(hoursPerWeekOf([old, recent])).toBe(8)
  })

  it('gives Claude the topic’s words, companies, stages and code’s figures only', () => {
    const jobs = [job('a', 'Stripe', 'Interviewing', [['a1', 'Kubernetes', 'core', 'new']])]
    const topics = rank(jobs)
    expect(topicsSeen(topics, [jobs[0].target], 5)).toEqual([
      {
        key: 'kubernetes',
        topic: 'Kubernetes',
        jobs: [{ company: 'Stripe', stage: 'Interviewing', must: true, fresh: true }],
        of: 1,
        hours: 15,
        weeks: 3,
        hoursPerWeek: 5,
        pathInProgress: false
      }
    ])
  })
})
