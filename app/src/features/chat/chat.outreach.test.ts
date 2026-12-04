// The Networking coach and outreach plans (#357, docs/specs/networking.md): the way in for each saved job in the PRD's
// order, one step at a time; Done and Not this one saved as a plan; and no contact's name or note ever reaches Claude.
import { describe, expect, it } from 'vitest'
import type { Contact, Target } from '../../model/types'
import { AT, aConversation, aCoachMessage, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { nextActions } from '../../domain/nextActions'
import { DEFINITIONS } from '../coaches'
import { createChatStore } from './chatStore'
import { NETWORKING_HELLO, SEARCH_ASK_FIRM, SEARCH_ASK_PERSON } from './copy'
import { buildDraft, resolveDraft, draftFacts } from './drafts'
import { isSearchContact } from '../../domain/contacts'
import { nextStep, outreachJobs, peopleFirst, waysIn } from './outreach'

const ACME_TOO = aTarget({
  id: 'tgt_acme2',
  company: 'ACME Inc',
  role: 'Designer',
  status: 'To apply',
  addedAt: '2026-11-01'
})

const ACME = aTarget({
  id: 'tgt_acme',
  company: 'Acme',
  role: 'Product Manager',
  status: 'To apply',
  addedAt: '2026-11-02'
})
const GLOBEX = aTarget({
  id: 'tgt_globex',
  company: 'Globex',
  role: 'Analyst',
  status: 'To apply',
  addedAt: '2026-11-01'
})
const DONE = aTarget({ id: 'tgt_done', company: 'Initech', role: 'PM', status: 'Applied', addedAt: '2026-11-03' })
const PRIYA: Contact = {
  id: 'con_priya',
  name: 'Priya Okonkwo',
  company: 'Acme',
  how: 'Worked together',
  note: 'ZEBRA-NOTE',
  addedAt: AT,
  updatedAt: AT
}
const targets = new Map<string, Target>([ACME, GLOBEX, DONE].map((t) => [t.id, t]))

describe('the outreach plan, by code (#357)', () => {
  it('covers the jobs still to apply for, newest first', () => {
    expect(outreachJobs([GLOBEX, DONE, ACME]).map((t) => t.id)).toEqual(['tgt_acme', 'tgt_globex'])
  })
  it('gives the ways in in order: a contact added there, the person’s network, an informational interview, applying', () => {
    expect(waysIn(ACME, [PRIYA], []).map((s) => s.way)).toEqual(['referral', 'network', 'informational', 'apply'])
    expect(waysIn(GLOBEX, [PRIYA], []).map((s) => s.way)).toEqual(['network', 'informational', 'apply'])
  })
  it('shows one step at a time: Done moves to the next job, Not this one to the next way in', () => {
    const ids = ['tgt_acme', 'tgt_globex']
    expect(nextStep(ids, null, targets, [PRIYA], [])).toMatchObject({ targetId: 'tgt_acme', way: 'referral' })
    expect(nextStep(ids, { done: [], passed: ['tgt_acme:referral'] }, targets, [PRIYA], [])).toMatchObject({
      targetId: 'tgt_acme',
      way: 'network'
    })
    expect(nextStep(ids, { done: ['tgt_acme'], passed: [] }, targets, [PRIYA], [])).toMatchObject({
      targetId: 'tgt_globex',
      way: 'network'
    })
    expect(nextStep(ids, { done: ids, passed: [] }, targets, [PRIYA], [])).toBeNull()
  })
})

describe('a day to check back, and a contact asked once (#474)', () => {
  it('skips a job until the day the person picked to check back, then shows it again', () => {
    const waitingAcme = { ...ACME, dueOn: '2026-12-07' }
    const ts = new Map<string, Target>([waitingAcme, GLOBEX].map((t) => [t.id, t]))
    const ids = ['tgt_acme', 'tgt_globex']
    expect(nextStep(ids, null, ts, [PRIYA], [], '2026-11-30')).toMatchObject({ targetId: 'tgt_globex' })
    expect(nextStep(ids, null, ts, [PRIYA], [], '2026-12-07')).toMatchObject({ targetId: 'tgt_acme' })
    expect(nextStep(['tgt_acme'], null, ts, [PRIYA], [], '2026-11-30')).toBeNull()
  })
  it('never asks the same contact for two jobs: the second job at that company goes to the next contact or the person’s network', () => {
    const ts = new Map<string, Target>([ACME, ACME_TOO].map((t) => [t.id, t]))
    const ids = ['tgt_acme', 'tgt_acme2']
    const first = { done: [], passed: ['tgt_acme:referral', 'tgt_acme:network', 'tgt_acme:informational'] }
    // Priya was asked for Acme; the Designer job at Acme is not a second ask to her.
    expect(nextStep(ids, { ...first, done: ['tgt_acme'] }, ts, [PRIYA], [])).toMatchObject({
      targetId: 'tgt_acme2',
      way: 'network'
    })
    const SAM: Contact = { ...PRIYA, id: 'con_sam', name: 'Sam Ito' }
    expect(nextStep(ids, { ...first, done: ['tgt_acme'] }, ts, [PRIYA, SAM], [])).toMatchObject({
      targetId: 'tgt_acme2',
      way: 'referral',
      contactId: 'con_sam'
    })
  })
  it('Today keeps a check-back step quiet until its day', () => {
    const t = { ...ACME, tier: 1 as const, dueOn: '2026-12-07', nextStep: 'Check back', nextStepBy: 'person' as const }
    const list = (today: string) =>
      nextActions({ targets: [t], records: [], resumes: [], today, fits: [] }).map((a) => a.kind)
    expect(list('2026-11-30')).toEqual([])
    expect(list('2026-12-07')).toEqual(['next-step'])
  })
})

describe('the Networking coach in a conversation (#357)', () => {
  async function start(chat: unknown[] = []) {
    const rt = fakeRuntime({ ai: { secondOpinion: { verdicts: [] } }, chat } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      targets: [ACME, GLOBEX, DONE],
      contacts: [PRIYA],
      conversations: [
        aConversation({
          id: 'c1',
          coach: 'networking',
          messages: [aCoachMessage([NETWORKING_HELLO], 'h', 'networking')]
        })
      ]
    } as never)
    await repo.contacts.put(PRIYA)
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'networking', chat: true })
    await store.getState().load()
    return { rt, repo, store }
  }

  it('offers the plan with saveOutreachPlan, and Done saves it as a plan of kind outreach', async () => {
    const { store, repo, rt } = await start([
      [{ toolCall: { name: 'saveOutreachPlan', input: {} } }],
      [{ text: 'Here is a plan, one step at a time.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'help me reach people at the jobs I saved' }])
    expect(rt.chatCalls[0].tools).toContain('saveOutreachPlan')
    const msg = store
      .getState()
      .conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === 'outreach'))!
    await store.getState().outreachMark(msg.id, { targetId: 'tgt_acme', way: 'referral' }, 'done')
    // Done on an ask moves Acme on to applying; Done on applying finishes it.
    let [plan] = await repo.plans.all()
    expect(plan).toMatchObject({ kind: 'outreach', targetIds: ['tgt_acme', 'tgt_globex'], done: [] })
    await store.getState().outreachMark(msg.id, { targetId: 'tgt_acme', way: 'apply' }, 'done')
    ;[plan] = await repo.plans.all()
    expect(plan).toMatchObject({ done: ['tgt_acme'] })
  })

  it('Done on an ask with a day to check back saves it on the job as its date and next step; without one, the job is left as it was (#474)', async () => {
    const { store, repo } = await start([
      [{ toolCall: { name: 'saveOutreachPlan', input: {} } }],
      [{ text: 'Here is a plan, one step at a time.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'help me reach people at the jobs I saved' }])
    const msg = store
      .getState()
      .conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === 'outreach'))!
    await store
      .getState()
      .outreachMark(msg.id, { targetId: 'tgt_acme', way: 'referral', contactId: 'con_priya' }, 'done', '2026-12-07')
    const acme = await repo.targets.get('tgt_acme')
    expect(acme).toMatchObject({ dueOn: '2026-12-07', nextStepBy: 'person', status: 'To apply' })
    expect(acme!.nextStep).toContain('Priya Okonkwo')
    expect(acme!.nextStep).toContain('2026-12-07')
    await store.getState().outreachMark(msg.id, { targetId: 'tgt_globex', way: 'network' }, 'done')
    const globex = await repo.targets.get('tgt_globex')
    expect(globex!.dueOn).toBeUndefined()
    expect(globex!.nextStep).toBe(GLOBEX.nextStep)
    expect(globex!.nextStepBy).toBeUndefined()
  })

  it('sends no contact’s name or note to Claude, whatever tools it calls', async () => {
    const { store, rt } = await start([
      [
        { toolCall: { name: 'listContacts', input: {} } },
        { toolCall: { name: 'saveOutreachPlan', input: {} } },
        { toolCall: { name: 'getJob', input: { id: 'tgt_acme' } } }
      ],
      [{ text: 'Ask your contact at Acme.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'who could I ask about my saved jobs?' }])
    const sent = JSON.stringify(rt.chatCalls)
    expect(sent).not.toContain('Priya')
    expect(sent).not.toContain('Okonkwo')
    expect(sent).not.toContain('ZEBRA-NOTE')
    expect(DEFINITIONS.networking.tools).toEqual(expect.arrayContaining(['listContacts', 'saveOutreachPlan']))
    expect(DEFINITIONS.networking.tools).not.toContain('writeResume')
  })

  it('a reply that names a person the person never added is left out', async () => {
    const { store } = await start([[{ text: 'Ask Sarah Chen at Acme for a referral.' }]])
    await store.getState().send([{ kind: 'words', text: 'who could I ask at Acme?' }])
    expect(JSON.stringify(store.getState().conv!.messages.at(-1))).not.toContain('Sarah Chen')
  })
})

describe('a way in that starts from a person, not a job (#475)', () => {
  const HEIDRICK: Contact = {
    id: 'con_jane',
    name: 'Jane Moss',
    company: 'Heidrick Partners',
    how: 'Search firm or recruiter',
    note: 'ZEBRA-NOTE',
    addedAt: AT,
    updatedAt: AT
  }
  // Initech has a job already applied to, and none still to apply for.
  const BOARD: Contact = { ...PRIYA, id: 'con_ana', name: 'Ana Ruiz', company: 'Initech', how: 'Worked together' }

  it('knows a search firm or recruiter by how the person knows them, or by their role', () => {
    expect(isSearchContact(HEIDRICK)).toBe(true)
    expect(isSearchContact({ role: 'Executive recruiter' })).toBe(true)
    expect(isSearchContact({ role: 'Search partner' })).toBe(true)
    expect(isSearchContact(PRIYA)).toBe(false)
  })
  it('offers a search firm and someone at a company with no job still to apply for first, then the jobs', () => {
    const ids = ['tgt_acme', 'tgt_globex']
    const all = [PRIYA, HEIDRICK, BOARD]
    expect(peopleFirst(all, targets.values(), []).map((c) => c.id)).toEqual(['con_jane', 'con_ana'])
    expect(nextStep(ids, null, targets, all, [])).toEqual({ way: 'person', contactId: 'con_jane' })
    expect(nextStep(ids, { done: ['con_jane'], passed: [] }, targets, all, [])).toEqual({
      way: 'person',
      contactId: 'con_ana'
    })
    // Not this one passes on that person; then the jobs, with Priya asked about Acme only.
    expect(nextStep(ids, { done: ['con_jane'], passed: ['con_ana:person'] }, targets, all, [])).toMatchObject({
      targetId: 'tgt_acme',
      way: 'referral',
      contactId: 'con_priya'
    })
  })
  it('works with no saved jobs, and never asks a contact given a job ask for a conversation as well', () => {
    expect(nextStep([], null, new Map(), [HEIDRICK], [])).toEqual({ way: 'person', contactId: 'con_jane' })
    // An in-house recruiter at Acme who is the contact for the Acme job gets that ask only.
    const inHouse: Contact = { ...PRIYA, role: 'Recruiter' }
    expect(peopleFirst([inHouse], targets.values(), [], new Set(['con_priya']))).toEqual([])
  })
  it('drafts a note about the search from confirmed facts, with the contact’s name and never their note', () => {
    const facts = draftFacts('search', RESUME_RECORDS)
    expect(facts.length).toBeGreaterThan(0)
    const card = { kind: 'search' as const, targetId: '', contactId: 'con_jane', facts, leftOut: [] }
    const text = (searchFirm: boolean) =>
      resolveDraft(
        buildDraft(card, {
          to: { name: HEIDRICK.name, company: HEIDRICK.company },
          records: RESUME_RECORDS,
          today: new Date(2026, 10, 30),
          wants: 'a CFO role at a growth-stage company',
          searchFirm
        }),
        card,
        RESUME_RECORDS
      ).text
    expect(text(true)).toMatch(/^Hi Jane,/)
    expect(text(true)).toContain('I’m looking for my next role: a CFO role at a growth-stage company.')
    expect(text(true)).toContain(SEARCH_ASK_FIRM)
    expect(text(false)).toContain(SEARCH_ASK_PERSON)
    expect(text(true)).not.toContain('ZEBRA-NOTE')
  })
})

describe('a person-first step in a conversation (#475)', () => {
  const HEIDRICK: Contact = {
    id: 'con_jane',
    name: 'Jane Moss',
    company: 'Heidrick Partners',
    how: 'Search firm or recruiter',
    note: 'ZEBRA-NOTE',
    addedAt: AT,
    updatedAt: AT
  }
  it('offers a plan with no saved jobs, drafts the note, and Done finishes the step; Claude never sees the name', async () => {
    const rt = fakeRuntime({
      ai: { secondOpinion: { verdicts: [] } },
      chat: [[{ toolCall: { name: 'saveOutreachPlan', input: {} } }], [{ text: 'Here is a first step.' }]]
    } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      targets: [DONE],
      conversations: [
        aConversation({
          id: 'c1',
          coach: 'networking',
          messages: [aCoachMessage([NETWORKING_HELLO], 'h', 'networking')]
        })
      ]
    } as never)
    await repo.contacts.put(HEIDRICK)
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'networking', chat: true })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'I am starting a search for a CFO role' }])
    const msg = store
      .getState()
      .conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === 'outreach'))!
    expect(msg).toBeDefined()
    await store.getState().outreachDraft(msg.id, { way: 'person', contactId: 'con_jane' })
    const [draft] = await repo.drafts.all()
    expect(draft).toMatchObject({ kind: 'search', targetId: '', contactId: 'con_jane' })
    await store.getState().outreachMark(msg.id, { way: 'person', contactId: 'con_jane' }, 'done')
    const [plan] = await repo.plans.all()
    expect(plan).toMatchObject({ kind: 'outreach', done: ['con_jane'] })
    const sent = JSON.stringify(rt.chatCalls)
    expect(sent).not.toContain('Jane')
    expect(sent).not.toContain('Heidrick')
    expect(sent).not.toContain('ZEBRA-NOTE')
  })
})
