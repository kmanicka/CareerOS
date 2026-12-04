// From Claude's logic (#534, PRD v2.5 5.3): the groups and their order, and what Accept and Dismiss write. Accept runs
// the same code as the matching card; nothing else is written; Dismiss deletes and Undo puts the item back.
import { describe, expect, it } from 'vitest'
import { checkInbox } from '../../ai/inbox'
import { createRepo } from '../../model/repo'
import type { Contact, InboxItem } from '../../model/types'
import { LEARN_LIMITS } from '../../runtime/limits'
import { AT, aPath, aRecord, aTarget, fakeRuntime } from '../../test/builders'
import {
  addResource,
  addStep,
  dismissItem,
  groupsOf,
  markAccepted,
  postingText,
  putBack,
  readView,
  saveJob,
  type Item
} from './inbox'

const NOW = new Date('2026-12-04T09:00:00.000Z')
const base = { at: '2026-12-01T09:00:00.000Z', via: 'chat' as const }
const PRIYA: Contact = { id: 'contact_priya', name: 'Priya Shah', company: 'Stripe', addedAt: AT, updatedAt: AT }
const JOB: InboxItem = {
  ...base,
  id: 'job_1',
  kind: 'job',
  company: 'Stripe',
  role: 'Senior Backend Engineer',
  location: 'Seattle',
  posted: '2026-12-01',
  link: 'https://stripe.com/jobs/1',
  says: 'Kafka.'
}
const STEP: InboxItem = { ...base, id: 'step_1', kind: 'contactStep', contactId: PRIYA.id, step: 'reconnect' }
const RES: InboxItem = {
  ...base,
  id: 'res_1',
  kind: 'resource',
  title: 'Patterns',
  link: 'https://example.com/p',
  says: 'Read me.'
}
const ONCALL = aRecord('position', { id: 'rec_oncall', organization: 'Northwind', title: 'On-call lead, payments' })
const NOTE: InboxItem = {
  ...base,
  id: 'note_1',
  kind: 'note',
  text: 'Lead with the on-call ownership you had at Northwind. [f:rec_oncall]'
}
const EVENT: InboxItem = {
  ...base,
  id: 'ev_1',
  kind: 'event',
  name: 'Meetup',
  eventKind: 'meetup',
  link: 'https://example.com/m'
}

async function setUp(items: InboxItem[] = [], paths = [aPath()]) {
  const rt = fakeRuntime()
  const repo = createRepo(rt.store)
  await repo.contacts.put(PRIYA)
  await repo.records.put(ONCALL)
  for (const p of paths) await repo.learningPaths.put(p)
  for (const i of items) await repo.inbox.put(i)
  return { rt, repo }
}
const shown = (items: InboxItem[]) =>
  checkInbox(items, { records: [ONCALL], contacts: [PRIYA], targets: [], paths: [aPath()], now: NOW }).items as Item[]
const one = <K extends Item['kind']>(i: InboxItem) => shown([i])[0] as Item<K>

describe('the groups', () => {
  it('come in a fixed order, newest first within each, and leave out briefings and empty groups', () => {
    const later = { ...JOB, id: 'job_2', at: '2026-12-02T09:00:00.000Z' }
    const brief: InboxItem = { ...base, id: 'b_1', kind: 'briefing', coach: 'career', due: [], next: [], found: [] }
    const items = [EVENT, NOTE, JOB, later, STEP, brief]
    const view = { inbox: { items: shown(items), dropped: [] }, records: [], contacts: [], targets: [], paths: [] }
    const groups = groupsOf(view, '2026-12-04')
    expect(groups.map((g) => g.kind)).toEqual(['job', 'contactStep', 'note', 'event'])
    expect(groups[0].items.map((i) => i.id)).toEqual(['job_2', 'job_1'])
  })

  it('show an accepted item only on the day it was accepted', () => {
    const today = { ...NOTE, id: 'n_today', accepted: { at: '2026-12-04T10:00:00.000Z' } }
    const before = { ...NOTE, id: 'n_before', accepted: { at: '2026-12-02T10:00:00.000Z' } }
    const view = {
      inbox: { items: shown([today, before]), dropped: [] },
      records: [],
      contacts: [],
      targets: [],
      paths: []
    }
    expect(groupsOf(view, '2026-12-04')[0].items.map((i) => i.id)).toEqual(['n_today'])
  })

  it('read nothing else while the inbox is empty', async () => {
    const { repo } = await setUp()
    const v = await readView(repo, NOW)
    expect(v.inbox.items).toEqual([])
    expect(v.records).toEqual([])
  })
})

describe('Accept', () => {
  it('saves a job as Jobs does, with company and role given, so Claude reads nothing', async () => {
    const { rt, repo } = await setUp([JOB])
    const { target, had } = await saveJob(repo, rt, one<'job'>(JOB))
    expect(had).toBe(false)
    expect(target).toMatchObject({
      company: 'Stripe',
      role: 'Senior Backend Engineer',
      location: 'Seattle',
      postedOn: '2026-12-01',
      url: 'https://stripe.com/jobs/1',
      status: 'To apply'
    })
    expect(rt.prompts).toEqual([])
    const source = await repo.sources.get(target.sourceId)
    expect(source?.text).toBe(postingText(one<'job'>(JOB)))
    expect(source?.text).toContain('Kafka.')
  })

  it('takes a job already saved from the same link as that job', async () => {
    const { rt, repo } = await setUp([JOB])
    await repo.targets.put(aTarget({ id: 'tgt_had', url: 'https://www.stripe.com/jobs/1/' }))
    const { target, had } = await saveJob(repo, rt, one<'job'>(JOB))
    expect([target.id, had]).toEqual(['tgt_had', true])
    expect(await repo.targets.all()).toHaveLength(1)
  })

  it('sets a contact step as the contact’s next step, due today, and keeps the private note', async () => {
    const { repo } = await setUp([STEP])
    await repo.contacts.put({ ...(await repo.contacts.get(PRIYA.id))!, note: 'Prefers email.' })
    const c = await addStep(repo, PRIYA.id, 'Reconnect with Priya Shah at Stripe', '2026-12-04')
    expect(c?.nextStep).toEqual({ text: 'Reconnect with Priya Shah at Stripe', due: '2026-12-04' })
    const saved = await repo.contacts.get(PRIYA.id)
    expect(saved).toMatchObject({ nextStep: c?.nextStep, note: 'Prefers email.' })
    expect(await addStep(repo, 'contact_gone', 'x', '2026-12-04')).toBeNull()
  })

  it('adds a resource to a path as found in Claude chat, once, and not past the most a path holds', async () => {
    const { repo } = await setUp([RES])
    const r = one<'resource'>(RES)
    const p = await addResource(repo, r, 'path_1', '2026-12-04')
    expect(p).not.toBe('gone')
    expect((await repo.learningPaths.get('path_1'))?.resources).toEqual([
      {
        id: 'r1',
        link: 'https://example.com/p',
        title: 'Patterns',
        says: 'Read me.',
        from: 'claude',
        added: '2026-12-04'
      }
    ])
    await addResource(repo, r, 'path_1', '2026-12-04')
    expect((await repo.learningPaths.get('path_1'))?.resources).toHaveLength(1)
    expect(await addResource(repo, r, 'path_gone', '2026-12-04')).toBe('gone')

    const full = aPath({
      id: 'path_full',
      resources: Array.from({ length: LEARN_LIMITS.resources }, (_, n) => ({
        id: `r${n + 1}`,
        link: `https://example.com/${n}`,
        from: 'you' as const,
        added: '2026-12-01'
      }))
    })
    await repo.learningPaths.put(full)
    expect(await addResource(repo, r, 'path_full', '2026-12-04')).toBe('full')
  })

  it('marks the item accepted with what it became, and changes nothing else', async () => {
    const { repo } = await setUp([NOTE])
    const accepted = await markAccepted(repo, 'note_1', undefined, NOW)
    expect(accepted).toEqual({ at: NOW.toISOString() })
    expect(await repo.inbox.all()).toEqual([expect.objectContaining({ id: 'note_1', accepted })])
    expect(await markAccepted(repo, 'note_gone', undefined, NOW)).toBeNull()
  })
})

describe('Dismiss', () => {
  it('deletes the item, and Undo puts it back as it was', async () => {
    const { repo } = await setUp([NOTE, JOB])
    const doc = await dismissItem(repo, 'note_1')
    expect(doc).toMatchObject({ id: 'note_1', text: NOTE.kind === 'note' ? NOTE.text : '' })
    expect((await repo.inbox.all()).map((d) => (d as InboxItem).id)).toEqual(['job_1'])
    await putBack(repo, doc!)
    expect((await readView(repo, NOW))?.inbox.items.map((i) => i.id).sort()).toEqual(['job_1', 'note_1'])
    expect(await dismissItem(repo, 'note_gone')).toBeNull()
  })
})
