// What a coach may read (#522, PRD v2.5 6.2): code gives a turn only the data the coach's `reads` names, and offers a
// tool group only when the coach may read what it works on.
import { describe, expect, it } from 'vitest'
import type { Contact, Offer } from '../model/types'
import { AT, aDraft, aLearningPlan, aFirstWeek, aPath, aRecord, aSource, aTarget, fakeRuntime } from '../test/builders'
import { runTurn, type TurnRequest } from './chat'
import type { CoachDefinition } from './context'
import { GROUP_NAMES, TOOL_GROUPS } from './tools'
import { GROUP_READS, mayRead, withReads } from './reads'

const SKILL = aRecord('skill', { id: 'r_go', name: 'Go' })
const JOB = aTarget({ id: 't_acme', company: 'Acme', role: 'Staff Engineer' })
const CONTACT: Contact = {
  id: 'k_1',
  name: 'Priya Okonkwo',
  company: 'Hooli',
  role: 'Engineering Manager',
  how: 'Former colleague',
  addedAt: AT,
  updatedAt: AT
}
const OFFER = { id: 'o_1', company: 'Acme', role: 'Staff Engineer' } as unknown as Offer
const COACH: CoachDefinition = {
  id: 'coach_x',
  role: 'coach the person set up in CareerOS',
  voice: '',
  rules: [],
  tools: ['handOver', ...TOOL_GROUPS.profile, ...TOOL_GROUPS.jobs, ...TOOL_GROUPS.network, ...TOOL_GROUPS.offers],
  groups: ['network'],
  hash: 'h'
}

function request(reads?: CoachDefinition['reads']): TurnRequest {
  return {
    coach: { ...COACH, ...(reads ? { reads } : {}) },
    records: [SKILL],
    direction: { wants: 'Staff roles', limits: '', skipped: false },
    job: { target: JOB, fit: null },
    brief: { targetId: JOB.id, recordIds: [SKILL.id] },
    messages: [],
    message: { words: 'What next?' },
    maxBytes: 262_144,
    conversationType: 'job',
    tools: {
      records: [SKILL],
      sources: [aSource({ kind: 'posting' }), aSource({ id: 'src_cv', kind: 'resume' })],
      targets: [JOB],
      fits: new Map(),
      answers: [],
      direction: null,
      contacts: [CONTACT],
      breaks: [],
      resumes: [],
      plans: [aLearningPlan({ id: 'p_learn' }), aFirstWeek({ id: 'p_week' })],
      paths: [aPath({ id: 'path_1' })],
      offers: [OFFER],
      drafts: [aDraft({ contactId: CONTACT.id, targetId: JOB.id })],
      today: new Date('2026-12-03T12:00:00Z')
    }
  }
}

describe('withReads', () => {
  it('changes nothing for a coach without reads', () => {
    const r = request()
    expect(withReads(r)).toBe(r)
  })

  it('gives a coach that reads only the profile its facts, and no job, contact, offer, plan or draft', () => {
    const r = withReads(request(['profile']))
    expect(r.records).toEqual([SKILL])
    expect(r.job).toBeUndefined()
    expect(r.brief).toEqual({ recordIds: [SKILL.id] })
    expect(r.tools).toMatchObject({ targets: [], contacts: [], offers: [], plans: [], paths: [], drafts: [] })
    expect(r.tools.fits.size).toBe(0)
    expect(r.tools.sources.map((s) => s.kind)).toEqual(['resume'])
  })

  it('gives a coach that reads jobs and learning no facts, direction or contacts', () => {
    const r = withReads(request(['jobs', 'learning']))
    expect(r.records).toEqual([])
    expect(r.direction).toBeNull()
    expect(r.brief).toEqual({ targetId: JOB.id, recordIds: [] })
    expect(r.job?.target).toBe(JOB)
    expect(r.tools.records).toEqual([])
    expect(r.tools.contacts).toEqual([])
    expect(r.tools.plans.map((p) => p.id)).toEqual(['p_learn', 'p_week'])
    expect(r.tools.paths?.map((p) => p.id)).toEqual(['path_1'])
    // The note to a contact is network data too.
    expect(r.tools.drafts).toEqual([])
  })
})

describe('mayRead', () => {
  it('names only kinds a coach can read, and lets every group through without reads', () => {
    for (const g of GROUP_NAMES) {
      expect(mayRead(g)).toBe(true)
      expect(mayRead(g, ['profile', 'jobs', 'network', 'learning', 'offers'])).toBe(true)
    }
    expect(GROUP_READS.browser).toEqual([])
    expect(mayRead('network', ['profile', 'jobs'])).toBe(false)
    expect(mayRead('fit', ['jobs'])).toBe(false)
  })
})

describe('a turn for a coach that may not read the network or offers', () => {
  it('offers no network or offers tool, refuses useTools for them, and sends no contact', async () => {
    const rt = fakeRuntime({
      chat: [
        [
          { toolCall: { name: 'useTools', input: { group: 'network' } } },
          { toolCall: { name: 'listContacts', input: {} } }
        ],
        [{ text: 'Done.' }]
      ],
      ai: { secondOpinion: { verdicts: [] } }
    } as never)
    await runTurn(rt, request(['profile', 'jobs']), { enabled: true })
    const first = rt.chatCalls[0]
    for (const t of [...TOOL_GROUPS.network, ...TOOL_GROUPS.offers]) expect(first.tools).not.toContain(t)
    const loader = JSON.stringify(first)
    expect(loader).not.toMatch(/"network"|"offers"/)
    const results = JSON.stringify(rt.chatCalls[1].messages)
    expect(results).toContain('not-allowed')
    expect(results).toContain('not-offered')
    expect(JSON.stringify(rt.chatCalls)).not.toContain(CONTACT.id)
  })
})
