import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { CAPABILITIES } from './capabilities'
import type { CareerBreak, Contact, EligibilityAnswer, FitRead } from '../model/types'
import { AT, aRecord, aSource, aTarget } from '../test/builders'

// Every 2.0a tool in PRD 10, as the issue (#312) lists them.
const TOOLS_2_0A = {
  read: [
    'profileStatus',
    'listFacts',
    'skillMap',
    'gapsAcrossJobs',
    'listJobs',
    'getJob',
    'getFitRead',
    'shortlist',
    'firstWeekPlan',
    'privacyFacts',
    'listContacts',
    'recruiterFlags',
    'explainLine',
    'suggestRoles'
  ],
  generate: ['readResume', 'readLink', 'readPosting', 'assessFit', 'writeResume', 'writeLinkedInEdits'],
  code: ['batchRead', 'draftMessage'],
  propose: [
    'proposeFact',
    'proposeEdit',
    'proposeBridge',
    'proposeCredential',
    'proposeCareerBreak',
    'proposeContact',
    'proposeInteraction',
    'leaveOut',
    'setDirection'
  ]
} as const

const registry = CAPABILITIES as Record<string, { kind: string; input: unknown; output: unknown; run: unknown }>

describe('the capability registry', () => {
  it('has an entry for every 2.0a tool in PRD 10, with its kind, a function and both schemas', () => {
    for (const [kind, names] of Object.entries(TOOLS_2_0A))
      for (const name of names) {
        const c = registry[name]
        expect(c, name).toBeDefined()
        expect(c.kind, name).toBe(kind)
        expect(typeof c.run, name).toBe('function')
        expect(c.input, name).toBeInstanceOf(z.ZodType)
        expect(c.output, name).toBeInstanceOf(z.ZodType)
      }
  })

  it('holds nothing but the 2.0a tools', () => {
    expect(Object.keys(registry).sort()).toEqual(Object.values(TOOLS_2_0A).flat().sort())
  })
})

// ───────── what a read may never return

const SECRETS = [
  // a rejected fact: its id, text and quote
  'rec_zz_rejected',
  'ZZREJECTED',
  'ZZREJQUOTE',
  // an answer to a deal-breaker or must-have, and what the fit read says once it is applied
  'zz-answer-key',
  'ZZASKED',
  'ZZROLEPICKED',
  'You said',
  // a contact's name, role and note, and the name typed on Jobs
  'ZZCONTACTNAME',
  'ZZNOTE',
  'ZZCROLE',
  'ZZJOBCONTACT',
  // a career break's reason
  'ZZREASON'
]

const records = [
  aRecord('person', { id: 'rec_me', name: 'Sam Lee' }),
  aRecord('position', { id: 'rec_p1', organization: 'Acme', title: 'Platform Engineer', start: '2020-01' }),
  aRecord('position', { id: 'rec_p0', organization: 'Globex', title: 'Engineer', start: '2017-01', end: '2018-06' }),
  aRecord('achievement', { id: 'rec_a1', positionId: 'rec_p1', text: 'Cut deploy time 40% with Kubernetes' }),
  aRecord('skill', { id: 'rec_k1', name: 'Kubernetes' }),
  aRecord('skill', { id: 'rec_k2', name: 'SQL', review: 'unreviewed' }),
  aRecord('achievement', {
    id: 'rec_zz_rejected',
    positionId: 'rec_p1',
    text: 'ZZREJECTED Led the Kubernetes classroom lesson plans',
    review: 'rejected',
    prov: { quote: 'ZZREJQUOTE' }
  }),
  aRecord('skill', { id: 'rec_zz_rejected2', name: 'ZZREJECTED skill', review: 'rejected' })
]
const target = aTarget({
  id: 'tgt_1',
  company: 'Acme',
  role: 'Platform Engineer',
  contact: 'ZZJOBCONTACT',
  requirements: [
    { id: 'req_1', text: 'Kubernetes', tier: 'core', quote: 'Kubernetes' },
    { id: 'req_2', text: 'Authorized to work in the US', tier: 'gate', quote: 'Authorized to work in the US' },
    { id: 'req_3', text: 'Terraform', tier: 'listed', quote: 'Terraform' }
  ]
})
const other = aTarget({ id: 'tgt_2', company: 'Initech', role: 'SRE', addedAt: '2026-11-02T00:00:00.000Z' })
const targets = [target, other]
// The read once the person answered No to the gate: what applyAnswers leaves on it (domain/eligibility.ts).
const fit: FitRead = {
  id: 'fit_1',
  targetId: 'tgt_1',
  items: [
    { requirementId: 'req_1', result: 'met', recordIds: ['rec_a1', 'rec_zz_rejected', 'rec_k1'], note: 'Shown' },
    { requirementId: 'req_2', result: 'new', recordIds: [], note: "You said you can't meet this." },
    { requirementId: 'req_3', result: 'new', recordIds: [], note: 'Not shown' }
  ],
  gaps: ['req_3'],
  verdict: 'skip',
  reason: "You said you can't meet this must-have: Authorized to work in the US",
  baseVerdict: 'apply',
  baseReason: 'Kubernetes is shown in your work at Acme.',
  createdAt: AT
}
const fits = new Map([['tgt_1', fit]])
const answers: EligibilityAnswer[] = [
  { key: 'zz-answer-key', kind: 'other', asked: 'ZZASKED', answer: 'no', roles: ['ZZROLEPICKED'], updatedAt: AT }
]
const contacts: Contact[] = [
  {
    id: 'contact_1',
    name: 'ZZCONTACTNAME',
    company: 'Initech',
    role: 'ZZCROLE',
    how: 'Worked together',
    note: 'ZZNOTE',
    addedAt: AT,
    updatedAt: AT
  }
]
const breaks: CareerBreak[] = [
  { id: 'brk_1', start: '2018-07', end: '2019-12', label: 'caring', reason: 'ZZREASON', addedAt: AT, updatedAt: AT }
]
const today = new Date('2026-11-30T12:00:00Z')
const direction = { wants: 'Platform engineering', limits: '', skipped: false }
const jobs = { targets, fits, records, answers, direction, contacts, today }

/** Each read, run on data that holds every secret. A read added to the registry must be added here. */
const READS: Record<(typeof TOOLS_2_0A.read)[number], () => unknown> = {
  profileStatus: () => CAPABILITIES.profileStatus.run({ records, sources: [aSource()], targets, direction }),
  listFacts: () => [
    CAPABILITIES.listFacts.run({ records }),
    CAPABILITIES.listFacts.run({ records, words: 'kubernetes' }),
    CAPABILITIES.listFacts.run({ records, kind: 'achievement' })
  ],
  skillMap: () => CAPABILITIES.skillMap.run({ records, targets, fits }),
  gapsAcrossJobs: () => CAPABILITIES.gapsAcrossJobs.run({ targets, fits, records, answers, direction }),
  listJobs: () => CAPABILITIES.listJobs.run(jobs),
  getJob: () => [CAPABILITIES.getJob.run({ ...jobs, id: 'tgt_1' }), CAPABILITIES.getJob.run({ ...jobs, id: 'tgt_2' })],
  getFitRead: () => CAPABILITIES.getFitRead.run({ targetId: 'tgt_1', targets, fits, records }),
  shortlist: () => CAPABILITIES.shortlist.run(jobs),
  firstWeekPlan: () => CAPABILITIES.firstWeekPlan.run({ records, sources: [aSource()], targets }),
  privacyFacts: () => CAPABILITIES.privacyFacts.run({}),
  listContacts: () => CAPABILITIES.listContacts.run({ contacts }),
  recruiterFlags: () => CAPABILITIES.recruiterFlags.run({ records, breaks, today }),
  explainLine: () => [
    CAPABILITIES.explainLine.run({
      line: { section: 'experience', positionId: 'rec_p1', text: 'Cut deploy time 40%', restsOn: ['rec_a1'] },
      records
    }),
    CAPABILITIES.explainLine.run({
      line: { section: 'experience', positionId: 'rec_p1', text: 'Led lesson plans', restsOn: ['rec_zz_rejected'] },
      records
    })
  ],
  suggestRoles: () => CAPABILITIES.suggestRoles.run({ records })
}

describe('a read', () => {
  it('is tested here for every read in the registry', () => {
    const reads = Object.entries(registry).flatMap(([name, c]) => (c.kind === 'read' ? [name] : []))
    expect(reads.sort()).toEqual(Object.keys(READS).sort())
  })

  it.each(Object.keys(READS))(
    '%s never returns a rejected fact, an answer, a contact name or note, or a break reason',
    (name) => {
      const out = JSON.stringify(READS[name as keyof typeof READS]())
      for (const secret of SECRETS) expect(out, `${name}: ${secret}`).not.toContain(secret)
    }
  )

  it.each(Object.keys(READS).filter((n) => !['listFacts', 'getJob', 'explainLine'].includes(n)))(
    '%s returns what its output schema says',
    (name) => {
      const out = READS[name as keyof typeof READS]()
      expect(() => (registry[name].output as z.ZodType).parse(out)).not.toThrow()
    }
  )

  it.each(['listFacts', 'getJob', 'explainLine'])('%s returns what its output schema says', (name) => {
    for (const out of READS[name as keyof typeof READS]() as unknown[])
      expect(() => (registry[name].output as z.ZodType).parse(out)).not.toThrow()
  })

  it('still sees what is there: facts, jobs, the read and the flags', () => {
    expect(CAPABILITIES.listFacts.run({ records, words: 'kubernetes' }).map((f) => f.id)).toEqual(['rec_a1', 'rec_k1'])
    expect(CAPABILITIES.listJobs.run(jobs).map((j) => [j.id, j.fit?.verdict])).toEqual([
      ['tgt_1', 'apply'],
      ['tgt_2', undefined]
    ])
    const read = CAPABILITIES.getFitRead.run({ targetId: 'tgt_1', targets, fits, records })
    expect(read?.items[0].recordIds).toEqual(['rec_a1', 'rec_k1'])
    expect(read?.verdict).toBe('apply')
    expect(CAPABILITIES.recruiterFlags.run({ records, breaks, today }).map((f) => f.kind)).toContain('break')
    expect(CAPABILITIES.listContacts.run({ contacts })).toEqual([{ id: 'contact_1', company: 'Initech' }])
  })
})
