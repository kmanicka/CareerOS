// The state summary in each coach turn (#513): what code counts, what it never sends, and that it stays small.
import { describe, expect, it } from 'vitest'
import type { Contact, Plan, Target } from '../model/types'
import { AT, aDraft, aFirstWeek, aLearningPlan, aPath, aRecord, aSource, aTarget, fakeRuntime } from '../test/builders'
import { runTurn, type TurnRequest } from './chat'
import { buildTurn, type CoachDefinition } from './context'
import { MAX_STATE_BYTES, byteLength } from './size'
import { stateSummary, stateText, type StateInput } from './state'

const TODAY = new Date('2026-12-03T12:00:00Z')
const aContact = (over: Partial<Contact> = {}): Contact => ({
  id: 'con_1',
  name: 'ZEBRA Priya Shah',
  company: 'Acme',
  how: 'former-colleague',
  note: 'ZEBRA private note',
  addedAt: AT,
  updatedAt: AT,
  ...over
})
const input = (over: Partial<StateInput> = {}): StateInput => ({
  targets: [],
  fits: new Map(),
  plans: [],
  contacts: [],
  records: [],
  sources: [],
  drafts: [],
  today: TODAY,
  ...over
})

describe('the pipeline and what is due', () => {
  const jobs: Target[] = [
    aTarget({ id: 'tgt_new', status: 'To apply' }),
    aTarget({ id: 'tgt_new2', status: 'To apply' }),
    aTarget({ id: 'tgt_wait', status: 'Applied', statusSince: '2026-12-01' }),
    aTarget({ id: 'tgt_chase', status: 'Applied', statusSince: '2026-11-20' }),
    aTarget({ id: 'tgt_int', status: 'Interviewing', dueOn: '2026-12-05' }),
    aTarget({ id: 'tgt_offer', status: 'Offer', dueOn: '2026-12-04' }),
    aTarget({ id: 'tgt_past', status: 'Recruiter screen', dueOn: '2026-12-01' }),
    aTarget({ id: 'tgt_no', status: 'Rejected', statusSince: '2026-12-02' })
  ]
  const s = stateSummary(input({ targets: jobs }))

  it('counts saved jobs by stage', () => {
    expect(s.pipeline).toEqual({
      'To apply': 2,
      Applied: 2,
      Interviewing: 1,
      Offer: 1,
      'Recruiter screen': 1,
      Rejected: 1
    })
  })

  it('lists the jobs with a follow-up, a meeting or an offer due, soonest first', () => {
    expect(s.due).toEqual([
      { targetId: 'tgt_chase', kind: 'follow-up' },
      { targetId: 'tgt_past', kind: 'follow-up-meeting', meeting: 'screen' },
      { targetId: 'tgt_offer', kind: 'decide', inDays: 1 },
      { targetId: 'tgt_int', kind: 'prepare', meeting: 'interview', inDays: 2 }
    ])
  })

  it('says it in one line a section', () => {
    const text = stateText(s)
    expect(text).toContain('Saved jobs by stage: To apply 2, Applied 2,')
    expect(text).toContain('job tgt_offer: decide on the offer (its day: in 1 day)')
    expect(text).toContain('Due: job tgt_chase: follow up on the application;')
    expect(text).toContain('Network due: none.')
  })
})

describe('plans and learning', () => {
  const targets = [aTarget({ id: 'tgt_a' }), aTarget({ id: 'tgt_b' })]
  const outreach: Plan = {
    id: 'plan_out',
    kind: 'outreach',
    targetIds: ['tgt_a', 'tgt_b', 'tgt_gone'],
    done: ['tgt_a'],
    passed: [],
    createdAt: AT,
    updatedAt: AT
  }

  it('gives each open plan its ticked count and next unticked step, by id', () => {
    const s = stateSummary(
      input({
        targets,
        sources: [aSource()],
        plans: [aFirstWeek({ id: 'plan_fw', done: ['tell'] }), outreach]
      })
    )
    // A resume and a saved job tick two items from the data; the person ticked one.
    expect(s.plans).toEqual([
      { planId: 'plan_fw', kind: 'first-week', done: 3, total: 7, next: 'dates' },
      { planId: 'plan_out', kind: 'outreach', done: 1, total: 2, next: 'tgt_b' }
    ])
  })

  it('leaves out a removed plan and one with every step ticked', () => {
    const s = stateSummary(
      input({
        targets,
        plans: [
          aFirstWeek({ id: 'plan_rm', removed: true }),
          { ...outreach, done: ['tgt_a', 'tgt_b'] },
          aLearningPlan({ id: 'plan_l', weeks: 2, done: [0, 1] })
        ]
      })
    )
    expect(s.plans).toEqual([])
    expect(s.learning).toEqual([])
  })

  it('puts a learning plan under learning, by its weeks', () => {
    const s = stateSummary(input({ plans: [aLearningPlan({ id: 'plan_l', done: [0] })] }))
    expect(s.plans).toEqual([])
    expect(s.learning).toEqual([{ planId: 'plan_l', weeksDone: 1, weeks: 3, nextWeek: 2 }])
    expect(stateText(s)).toContain('Learning in progress: plan plan_l: 1 of 3 weeks done, next week 2.')
  })

  it('puts a learning path under learning, by its steps; a plan that became a path counts as its path (#530)', () => {
    const plan = aLearningPlan({ id: 'plan_l', done: [0] })
    const path = aPath({ id: 'path_plan_l', planId: 'plan_l' })
    const ticked = { ...path, steps: path.steps.map((x, i) => ({ ...x, done: i === 0 })) }
    const done = aPath({ id: 'path_done', steps: path.steps.map((x) => ({ ...x, done: true })) })
    const s = stateSummary(input({ plans: [plan], paths: [ticked, done] }))
    expect(s.learning).toEqual([{ pathId: 'path_plan_l', stepsDone: 1, steps: 3, nextWeek: 2 }])
    expect(stateText(s)).toContain('Learning in progress: path path_plan_l: 1 of 3 steps done, next step in week 2.')
    // The goal and steps are the person's words: never in the summary.
    expect(stateText(s)).not.toContain('SQL')
  })
})

describe('the network, by contact id', () => {
  const targets = [aTarget({ id: 'tgt_1' }), aTarget({ id: 'tgt_applied', status: 'Applied' })]
  const contacts = [aContact(), aContact({ id: 'con_2' })]

  it('lists a note copied to a contact long enough ago to follow up, once per contact', () => {
    const s = stateSummary(
      input({
        targets,
        contacts,
        drafts: [
          aDraft({ id: 'd1', kind: 'referral', contactId: 'con_1', copiedOn: '2026-11-25' }),
          aDraft({ id: 'd2', kind: 'informational', contactId: 'con_1', copiedOn: '2026-11-26' }),
          // Too recent, about a job already applied to, to a contact since deleted, never copied, or with no contact.
          aDraft({ id: 'd3', contactId: 'con_2', copiedOn: '2026-12-01' }),
          aDraft({ id: 'd4', contactId: 'con_2', targetId: 'tgt_applied', copiedOn: '2026-11-01' }),
          aDraft({ id: 'd5', contactId: 'con_gone', copiedOn: '2026-11-01' }),
          aDraft({ id: 'd6', contactId: 'con_2' }),
          aDraft({ id: 'd7', copiedOn: '2026-11-01' })
        ]
      })
    )
    expect(s.network).toEqual([{ contactId: 'con_1', kind: 'note-follow-up', targetId: 'tgt_1' }])
  })
})

describe('the network, by contact id (#526, D8)', () => {
  it('lists This week’s steps and next steps due, with relationship, warmth and days, never a name or company', () => {
    const s = stateSummary(
      input({
        contacts: [
          aContact({ id: 'con_1', relationship: 'former-colleague', warmth: 'know-well', lastContact: '2026-11-19' }),
          aContact({ id: 'con_2', nextStep: { text: 'ZEBRA step', due: '2026-12-05' } })
        ],
        interactions: [
          { id: 'i1', contactId: 'con_1', kind: 'intro', date: '2026-11-19', note: 'ZEBRA', addedAt: AT, updatedAt: AT }
        ]
      })
    )
    expect(s.network).toEqual([
      {
        kind: 'thank',
        contactId: 'con_1',
        basis: 'intro',
        daysAgo: 14,
        relationship: 'former-colleague',
        warmth: 'know-well',
        lastContactDaysAgo: 14
      },
      { contactId: 'con_2', kind: 'next-step', inDays: 2 }
    ])
    const text = stateText(s)
    expect(text).toContain(
      'Network due: contact con_1 (former-colleague, know-well, last contact 14 days ago): thank them, an intro made, no thank-you logged, 14 days ago; contact con_2: the next step they set is due in 2 days.'
    )
    expect(text).not.toMatch(/ZEBRA|Acme/)
  })
})

describe('what it never sends', () => {
  it('has no name, note, company, role, gap, posting words or deal-breaker answer, only ids', () => {
    const s = stateSummary(
      input({
        targets: [
          aTarget({
            id: 'tgt_1',
            company: 'ZEBRA Corp',
            role: 'ZEBRA Lead',
            pay: '$999,999',
            contact: 'ZEBRA Recruiter',
            nextStep: 'ZEBRA call back',
            nextStepBy: 'person',
            requirements: [{ id: 'req_1', text: 'ZEBRA skill', quote: 'ZEBRA', tier: 'core' }]
          }),
          aTarget({ id: 'tgt_2', status: 'Applied', company: 'ZEBRA Two', statusSince: '2026-11-01' })
        ],
        contacts: [aContact({ company: 'ZEBRA Co', role: 'ZEBRA role' })],
        drafts: [aDraft({ contactId: 'con_1', copiedOn: '2026-11-01', edited: 'ZEBRA draft words' })],
        plans: [aLearningPlan({ gap: 'ZEBRA gap' })],
        records: [aRecord('achievement', { id: 'rec_1', text: 'ZEBRA fact', numbers: [] })]
      })
    )
    const text = stateText(s)
    expect(text).not.toMatch(/ZEBRA|999/)
    expect(JSON.stringify(s)).not.toMatch(/ZEBRA|999/)
    expect(text).toContain('contact con_1')
  })
})

describe('its size', () => {
  it('stays under MAX_STATE_BYTES however much is stored, and says how many more there are', () => {
    // Ids as newId makes them: a prefix and 16 characters.
    const id = (p: string, i: number) => `${p}_${'x'.repeat(14)}${String(i).padStart(2, '0')}`
    const n = 60
    const targets = Array.from({ length: n }, (_, i) =>
      aTarget({ id: id('tgt', i), status: 'Offer', dueOn: '2026-12-10' })
    )
    const outreachTargets = Array.from({ length: n }, (_, i) => aTarget({ id: id('tgt_open', i) }))
    const s = stateSummary(
      input({
        targets: [...targets, ...outreachTargets],
        contacts: Array.from({ length: n }, (_, i) => aContact({ id: id('con', i) })),
        drafts: Array.from({ length: n }, (_, i) =>
          aDraft({ id: id('d', i), contactId: id('con', i), targetId: id('tgt_open', i), copiedOn: '2026-11-01' })
        ),
        plans: Array.from({ length: n }, (_, i): Plan[] => [
          {
            id: id('plan_o', i),
            kind: 'outreach',
            targetIds: [id('tgt_open', i)],
            done: [],
            passed: [],
            createdAt: AT,
            updatedAt: AT
          },
          aLearningPlan({ id: id('plan_l', i), weeks: 6 })
        ]).flat()
      })
    )
    const text = stateText(s)
    expect(byteLength(text)).toBeLessThanOrEqual(MAX_STATE_BYTES)
    expect(s.more).toEqual({ due: n - 8, plans: n - 8, network: n - 8, learning: n - 8 })
    expect(text).toContain(`and ${n - 8} more.`)
  })
})

const COACH: CoachDefinition = { id: 'career', role: 'Career coach', voice: 'Plain.', rules: [], tools: [], hash: 'h' }
const request = (): TurnRequest => ({
  coach: COACH,
  records: [],
  direction: null,
  messages: [],
  message: { words: 'What should I do this week?' },
  maxBytes: 262_144,
  conversationType: 'topic',
  tools: {
    records: [],
    sources: [],
    targets: [aTarget({ id: 'tgt_int', status: 'Interviewing', dueOn: '2026-12-04' })],
    fits: new Map(),
    answers: [],
    direction: null,
    contacts: [],
    breaks: [],
    resumes: [],
    plans: [],
    today: TODAY
  }
})
const sentText = (rt: ReturnType<typeof fakeRuntime>) =>
  rt.chatCalls[0].messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')

describe('in a coach turn', () => {
  it('comes after the profile digest and before the job', () => {
    const r = request()
    const t = buildTurn({ ...r, state: stateSummary(r.tools), job: { target: aTarget({ role: 'JOBMARK' }) } })
    const context = t.request.messages[0].content as string
    const at = (s: string) => context.indexOf(s)
    expect(at('The person’s profile')).toBeLessThan(at('Where the search stands'))
    expect(at('Where the search stands')).toBeLessThan(at('JOBMARK'))
  })

  it('is built by code and sent with each turn', async () => {
    const rt = fakeRuntime({ chat: [[{ text: 'Prepare for it.' }]] })
    await runTurn(rt, request(), { enabled: true })
    expect(sentText(rt)).toContain('job tgt_int: prepare for the interview (its day: in 1 day)')
  })

  it('is left out of a distress reply, which gives no counts or nudges', async () => {
    const rt = fakeRuntime({ chat: [[{ text: 'That sounds hard.' }]] })
    await runTurn(rt, request(), { enabled: true, mode: 'distress' })
    expect(sentText(rt)).not.toContain('Where the search stands')
  })
})
