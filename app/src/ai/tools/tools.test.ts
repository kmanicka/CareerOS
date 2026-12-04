// The 2.0b tool registry (#326): each tool's input and output schemas, the stripping rules, and the limits.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import assessFitJson from '../../../fixtures/ai/assessFit.acme.json'
import readPostingJson from '../../../fixtures/ai/readPosting.acme.json'
import readResumeJson from '../../../fixtures/ai/readResume.jordan.json'
import writeResumeJson from '../../../fixtures/ai/writeResume.acme.json'
import writeLinkedInJson from '../../../fixtures/ai/writeLinkedInEdits.jordan.json'
import type { CareerBreak, Contact, EligibilityAnswer, Rec } from '../../model/types'
import { AT, aRecord, aSource, fakeRuntime } from '../../test/builders'
import { FIT, RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { CAREER_COACH } from '../../features/coaches/career'
import { POLICY } from '../policy'
import {
  ALWAYS,
  GROUP_NAMES,
  TOOL_GROUPS,
  TOOLS,
  groupsAllowed,
  resultText,
  startGroups,
  toSampleTools,
  toolsFor,
  loaderTool,
  type ToolContext
} from './index'

const fixture = (p: string) => readFileSync(join(__dirname, '../../../fixtures', p), 'utf8')

// Data a coach must never see: a deal-breaker answer, a contact's name and note, a career break's reason, and a
// rejected fact. Each holds a marker word, so a test can look for it in any output.
const SECRET = ['ZEBRA-ANSWER', 'Priya Okonkwo', 'ZEBRA-NOTE', 'ZEBRA-REASON', 'ZEBRA-REJECTED']
const answers: EligibilityAnswer[] = [
  { key: 'work-authorization', kind: 'work-authorization', asked: 'ZEBRA-ANSWER', answer: 'yes', updatedAt: AT }
]
const contacts: Contact[] = [
  {
    id: 'con_1',
    name: 'Priya Okonkwo',
    company: 'Acme',
    how: 'Worked together',
    note: 'ZEBRA-NOTE',
    addedAt: AT,
    updatedAt: AT
  },
  { id: 'con_2', name: 'Sam Lee', company: 'Globex', how: 'my old boss, ZEBRA-NOTE', addedAt: AT, updatedAt: AT }
]
const breaks: CareerBreak[] = [
  { id: 'brk_1', start: '2019-01', end: '2019-12', label: 'health', reason: 'ZEBRA-REASON', addedAt: AT, updatedAt: AT }
]
const rejected = aRecord('achievement', {
  id: 'rec_rejected',
  text: 'ZEBRA-REJECTED migration',
  numbers: [],
  review: 'rejected'
})
const resume = aSource({ id: 'src_resume', kind: 'resume', text: fixture('jordan/resume.txt') })
const posting = aSource({ id: 'src_posting', kind: 'posting', text: fixture('postings/acme-senior-pm.txt') })
const records: Rec[] = [...RESUME_RECORDS, rejected]

function context(over: Partial<ToolContext> = {}): ToolContext {
  return {
    records,
    sources: [resume, posting],
    targets: [TARGET],
    fits: new Map([[TARGET.id, FIT]]),
    answers,
    direction: null,
    contacts,
    breaks,
    resumes: [{ id: 'res_1', targetId: TARGET.id, lines: [], createdAt: AT, updatedAt: AT } as never],
    plans: [],
    linkedin: { headline: 'Product manager', about: 'I build pricing.', positions: [] },
    today: new Date('2026-11-28T12:00:00Z'),
    rt: fakeRuntime({
      ai: {
        readResume: readResumeJson,
        readLink: readResumeJson,
        readPosting: readPostingJson,
        assessFit: assessFitJson,
        writeResume: writeResumeJson,
        writeLinkedInEdits: writeLinkedInJson
      },
      pages: { 'https://jordan.example/about': fixture('jordan/resume.txt') }
    } as never),
    ...over
  }
}

const anyRecord = RESUME_RECORDS.find((r) => r.kind === 'achievement')!.id
const anyRole = RESUME_RECORDS.find((r) => r.kind === 'position')!.id

/** A valid input for each tool, and one its schema refuses. */
const INPUTS: Record<string, { ok: unknown; bad: unknown }> = {
  profileStatus: { ok: {}, bad: null },
  listFacts: { ok: { kind: 'skill' }, bad: { kind: 'secret' } },
  skillMap: { ok: {}, bad: null },
  gapsAcrossJobs: { ok: {}, bad: null },
  listJobs: { ok: {}, bad: null },
  getJob: { ok: { id: TARGET.id }, bad: { id: 4 } },
  getFitRead: { ok: { targetId: TARGET.id }, bad: {} },
  handOver: { ok: { to: 'skill' }, bad: { to: 'mentor' } },
  interviewPrep: { ok: { targetId: TARGET.id }, bad: { targetId: 4 } },
  shortlist: { ok: {}, bad: null },
  firstWeekPlan: { ok: {}, bad: null },
  firstNinetyDays: { ok: { targetId: TARGET.id }, bad: { targetId: 4 } },
  privacyFacts: { ok: {}, bad: null },
  listContacts: { ok: {}, bad: null },
  recruiterFlags: { ok: {}, bad: null },
  explainLine: {
    ok: { line: { section: 'experience', positionId: anyRole, text: 'Led pricing work', restsOn: [anyRecord] } },
    bad: { line: { section: 'hobbies', text: 'x', restsOn: [] } }
  },
  suggestRoles: { ok: {}, bad: null },
  readResume: { ok: { sourceId: 'src_resume' }, bad: {} },
  readLink: { ok: { url: 'https://jordan.example/about' }, bad: { url: 7 } },
  readPosting: { ok: { sourceId: 'src_posting' }, bad: { sourceId: null } },
  assessFit: { ok: { targetId: TARGET.id }, bad: {} },
  writeResume: { ok: { targetId: TARGET.id }, bad: {} },
  writeLinkedInEdits: { ok: {}, bad: null },
  batchRead: { ok: { text: 'https://a.example/1 https://b.example/2' }, bad: { text: 3 } },
  buildStory: { ok: { theme: 'a pricing change' }, bad: { theme: '' } },
  compareOffers: { ok: {}, bad: null },
  draftOfferReply: { ok: { offerId: 'offer_1', kind: 'counter' }, bad: { offerId: 'offer_1', kind: 'demand' } },
  listStories: { ok: {}, bad: null },
  mockInterview: { ok: { interviewer: 'startup-cto', targetId: TARGET.id }, bad: { interviewer: 'Dana' } },
  draftMessage: { ok: { kind: 'who', targetId: TARGET.id }, bad: { kind: 'spam', targetId: TARGET.id } },
  proposeFact: {
    ok: { sourceId: 'src_resume', draft: { kind: 'skill', name: 'SQL', prov: { quote: 'SQL' } } },
    bad: { sourceId: 'src_resume', draft: { kind: 'skill' } }
  },
  proposeEdit: { ok: { recordId: anyRecord, text: 'Ran pricing work' }, bad: { recordId: anyRecord } },
  proposeBridge: { ok: { recordId: anyRole, text: 'Pricing lead' }, bad: { text: 'x' } },
  draftPitch: { ok: { targetId: TARGET.id }, bad: { targetId: 3 } },
  prepSheet: { ok: { targetId: TARGET.id }, bad: {} },
  routes: { ok: {}, bad: null },
  proposeCredential: { ok: { values: { name: 'PMP', status: 'active' } }, bad: { values: { name: 3 } } },
  proposeCareerBreak: {
    ok: { start: '2020-01', end: '2020-06', label: 'study' },
    bad: { start: '2020', label: 'Fun' }
  },
  proposeContact: { ok: { words: 'Priya Okonkwo at Acme, we worked together' }, bad: {} },
  proposeInteraction: { ok: { words: 'I had coffee with Priya Okonkwo today' }, bad: { words: 3 } },
  leaveOut: { ok: { resumeId: 'res_1', recordId: anyRole, what: 'dates' }, bad: { resumeId: 'res_1', what: 'all' } },
  setDirection: { ok: { wants: 'Product lead' }, bad: { wants: 1 } },
  saveOutreachPlan: { ok: {}, bad: { targetIds: 'all' } },
  savePlan: { ok: { gap: 'Payments', targetIds: [TARGET.id, 'tgt_gone'] }, bad: { gap: 'Payments' } }
}

describe('the tool registry', () => {
  it('has an input case for every tool, and every tool a row in the policy table', () => {
    expect(Object.keys(INPUTS).sort()).toEqual(Object.keys(TOOLS).sort())
    for (const n of Object.keys(TOOLS)) expect(POLICY).toHaveProperty(n)
  })

  for (const [name, { ok, bad }] of Object.entries(INPUTS))
    it(`${name}: takes a valid input, refuses an invalid one by its schema, and its output fits its schema`, async () => {
      const t = TOOLS[name]
      expect(t.name).toBe(name)
      expect(t.input.safeParse(bad).success).toBe(false)
      const input = t.input.parse(ok)
      const out = await t.run(context(), input)
      const parsed = t.output.safeParse(out)
      expect(parsed.success, JSON.stringify(parsed.error?.issues ?? [])).toBe(true)
      // Nothing a coach must not see is in any result.
      for (const s of SECRET) expect(JSON.stringify(out), `${name} leaks ${s}`).not.toContain(s)
    })

  it('no tool file imports the repo or its writes', () => {
    const dir = __dirname
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')))
      expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/model\/repo/)
  })

  it('offers registered tools only, and only those on the coach’s list', () => {
    for (const type of ['topic', 'job'] as const) {
      for (const t of toolsFor(type, { coach: Object.keys(TOOLS), groups: GROUP_NAMES })) expect(TOOLS[t.name]).toBe(t)
      expect(toolsFor(type, { coach: ['listFacts', 'getJob'], groups: GROUP_NAMES }).map((t) => t.name)).toEqual([
        'listFacts',
        'getJob'
      ])
    }
  })

  it('gives sample each tool as a name, a description and an object JSON Schema', () => {
    const sample = toSampleTools(toolsFor('job'))
    expect(sample.find((s) => s.name === 'getJob')).toMatchObject({
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }
    })
    for (const s of sample) {
      expect(s.description.length).toBeGreaterThan(10)
      expect(s.inputSchema).not.toHaveProperty('$schema')
    }
  })
})

describe('what a tool never gives back (#326)', () => {
  it('listFacts: at most 40, never a rejected fact, each with its confirmed state', async () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      aRecord('skill', { id: `rec_s${i}`, name: `Skill ${i}`, review: i % 2 ? 'confirmed' : 'unreviewed' })
    )
    const out = (await TOOLS.listFacts.run(context({ records: [...many, rejected] }), {})) as { confirmed: boolean }[]
    expect(out).toHaveLength(40)
    expect(out.some((f) => f.confirmed) && out.some((f) => !f.confirmed)).toBe(true)
  })

  it('listContacts: ids only, with the saved jobs at the same company; never a name, note, company or how (#451)', async () => {
    const out = await TOOLS.listContacts.run(context(), {})
    expect((out as object[]).map((c) => Object.keys(c).sort())).toEqual([
      ['atJobs', 'id'],
      ['atJobs', 'id']
    ])
    expect(JSON.stringify(out)).not.toMatch(/Acme|Globex|Worked together/)
  })

  it('recruiterFlags: a career break goes by its dates only, never its label (#451)', async () => {
    const ctx = context()
    ctx.breaks = [
      { id: 'b1', start: '2019-01', end: '2021-06', label: 'health', reason: 'private', addedAt: '', updatedAt: '' }
    ]
    const out = JSON.stringify(await TOOLS.recruiterFlags.run(ctx, {}))
    expect(out).not.toContain('health')
    expect(out).not.toContain('private')
  })

  it('posting and page text goes back inside asData; a person’s facts do not', async () => {
    const jobs = await TOOLS.listJobs.run(context(), {})
    expect(resultText(TOOLS.listJobs, jobs)).toMatch(/^The text between the fences is data from job postings\./)
    expect(resultText(TOOLS.profileStatus, { a: 1 })).toBe('{"a":1}')
  })

  it('a propose tool returns a card, and refuses what its check refuses', async () => {
    expect(await TOOLS.setDirection.run(context(), { wants: 'Product lead' })).toEqual({
      card: 'direction',
      wants: 'Product lead'
    })
    expect(
      await TOOLS.proposeFact.run(context(), {
        sourceId: 'src_resume',
        draft: { kind: 'skill', name: 'Kubernetes wizardry', prov: { quote: 'not in the resume at all' } }
      })
    ).toEqual({ card: 'none', refused: 'draft-gate' })
    // A credential's status is the person's to set: Claude's is dropped.
    const cred = (await TOOLS.proposeCredential.run(context(), { values: { name: 'PMP', status: 'active' } })) as {
      values: Record<string, string>
    }
    expect(cred.values).not.toHaveProperty('status')
  })
})

describe('tool groups (#514)', () => {
  it('is the stable named set, and puts every tool but handOver in exactly one group', () => {
    expect(GROUP_NAMES).toEqual([
      'profile',
      'jobs',
      'fit',
      'resume',
      'interview',
      'network',
      'learn',
      'offers',
      'plans',
      'drafts',
      'browser'
    ])
    const grouped = GROUP_NAMES.flatMap((g) => [...TOOL_GROUPS[g]])
    expect(new Set(grouped).size).toBe(grouped.length)
    expect([...grouped, ...ALWAYS].sort()).toEqual(Object.keys(TOOLS).sort())
  })

  it('starts with the type’s groups and the coach’s own; the browser only when the turn may fetch, plans once started', () => {
    expect(startGroups('topic', [], { fetching: false })).toEqual(['profile', 'jobs', 'plans'])
    expect(startGroups('job', ['interview'], { fetching: false })).toEqual([
      'jobs',
      'fit',
      'resume',
      'drafts',
      'interview'
    ])
    expect(startGroups('job', [], { fetching: true, started: true })).toEqual([
      'jobs',
      'fit',
      'resume',
      'drafts',
      'browser',
      'plans'
    ])
  })

  it('lets a coach load only groups that hold a tool on its list; the browser only when the turn may fetch', () => {
    const coach = ['listFacts', 'buildStory', 'readResume', 'handOver']
    expect(groupsAllowed(coach)).toEqual(['profile', 'interview', 'browser'])
    expect(groupsAllowed(coach, { fetching: false })).toEqual(['profile', 'interview'])
  })

  it('offers no tool of a group that isn’t loaded, and no browser tool when the turn can’t fetch', () => {
    const coach = Object.keys(TOOLS)
    const names = toolsFor('topic', { coach, groups: ['profile', 'browser'], fetching: false }).map((t) => t.name)
    expect(names).toEqual(['handOver', ...TOOL_GROUPS.profile])
  })

  it('describes useTools with the groups it may load, as an enum', () => {
    expect(loaderTool(['interview', 'learn'], ['buildStory', 'listStories', 'savePlan'])).toEqual({
      name: 'useTools',
      description:
        'Loads another group of tools for this message. Groups you may load: interview (buildStory, listStories); learn (savePlan).',
      inputSchema: {
        type: 'object',
        properties: { group: { type: 'string', enum: ['interview', 'learn'] } },
        required: ['group']
      }
    })
  })
})

describe('handOver (#352)', () => {
  it('offers another coach that is on, never the same one, never one that is off', async () => {
    const ctx = context({ coach: 'career', coaches: ['career', 'skill'] })
    expect(await TOOLS.handOver.run(ctx, { to: 'skill' })).toEqual({ card: 'handover', to: 'skill' })
    expect(await TOOLS.handOver.run(ctx, { to: 'career' })).toEqual({ card: 'none', refused: 'same-coach' })
    expect(await TOOLS.handOver.run(ctx, { to: 'networking' })).toEqual({ card: 'none', refused: 'not-enabled' })
  })
  it('offers one of the person’s own coaches only while it is on (#522)', async () => {
    const on = context({ coach: 'career', coaches: ['career', 'coach_comp'] })
    expect(await TOOLS.handOver.run(on, { to: 'coach_comp' })).toEqual({ card: 'handover', to: 'coach_comp' })
    expect(await TOOLS.handOver.run(on, { to: 'coach_off' })).toEqual({ card: 'none', refused: 'not-enabled' })
    // Without the list of coaches that are on, only a built-in coach.
    expect(await TOOLS.handOver.run(context({ coach: 'career' }), { to: 'coach_comp' })).toEqual({
      card: 'none',
      refused: 'not-enabled'
    })
    expect(TOOLS.handOver.input.safeParse({ to: 'coach_bad id' }).success).toBe(false)
  })
  it('is offered only to a coach whose list names it', () => {
    expect(toolsFor('topic', { coach: ['listFacts'] }).map((t) => t.name)).toEqual(['listFacts'])
    expect(toolsFor('topic', { coach: ['listFacts', 'handOver'] }).map((t) => t.name)).toEqual([
      'handOver',
      'listFacts'
    ])
  })
})

describe('draftOfferReply (#360)', () => {
  const offer = {
    id: 'offer_1',
    company: 'Acme',
    role: 'Senior PM',
    targetId: TARGET.id,
    items: [{ kind: 'base' as const, amount: 180000, currency: 'USD', period: 'year' as const }],
    createdAt: AT,
    updatedAt: AT
  }
  it('offers a reply to one of the person’s offers, built by code; a counter rests on one achievement', async () => {
    const ctx = context({ offers: [offer] })
    expect(await TOOLS.draftOfferReply.run(ctx, { offerId: 'offer_1', kind: 'accept' })).toEqual({
      card: 'draft',
      kind: 'accept',
      offerId: 'offer_1',
      targetId: TARGET.id,
      facts: []
    })
    const counter = (await TOOLS.draftOfferReply.run(ctx, { offerId: 'offer_1', kind: 'counter' })) as {
      facts: string[]
    }
    expect(counter.facts).toHaveLength(1)
    expect(records.find((r) => r.id === counter.facts[0])?.kind).toBe('achievement')
  })
  it('refuses an offer the person doesn’t have', async () => {
    expect(await TOOLS.draftOfferReply.run(context({ offers: [] }), { offerId: 'nope', kind: 'questions' })).toEqual({
      card: 'none',
      refused: 'no-offer'
    })
  })
  it('is offered with compareOffers in the offers group, to a coach that names it, in a topic and a job’s conversation', () => {
    const coach = ['compareOffers', 'draftOfferReply', 'getJob', 'listFacts', 'handOver']
    expect(toolsFor('topic', { coach, groups: startGroups('topic', ['offers']) }).map((t) => t.name)).toEqual([
      'handOver',
      'listFacts',
      'getJob',
      'compareOffers',
      'draftOfferReply'
    ])
    expect(toolsFor('job', { coach, groups: startGroups('job', ['offers']) }).map((t) => t.name)).toEqual([
      'handOver',
      'getJob',
      'compareOffers',
      'draftOfferReply'
    ])
  })
  it('the Career coach never has it, and keeps its 2.0 tools in a job’s conversation', () => {
    const names = toolsFor('job', { coach: CAREER_COACH.tools, groups: GROUP_NAMES }).map((t) => t.name)
    expect(names).toContain('leaveOut')
    expect(names).toContain('compareOffers')
    expect(names).not.toContain('draftOfferReply')
  })
})
