// Briefings on open (#539, PRD v2.5 9.5): when CareerOS opens and a coach's run is due with no briefing, the page makes
// one, `via: 'open'`: Due and Found by code, next steps from Claude where it can take chat turns, else code's. Never
// on a break or for a coach that is off; quieter mode keeps one of each; a later scheduled briefing doesn't double up.
import { describe, expect, it } from 'vitest'
import { checkInbox } from '../../ai/inbox'
import type { Coach, Contact, InboxItem } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { briefingSteps } from '../chat'
import { CODE_WHY } from './copy'
import { briefOnOpen, codeSteps } from './open'

// Friday, Dec 4, 2026, 10:00 local; the coach runs on Mondays at 9:00, saved on Nov 20 with no task from Claude.
const NOW = new Date(2026, 11, 4, 10)
const iso = (d: number, h = 9, m = 4, mo = 11) => new Date(2026, mo, d, h, m).toISOString()
const COACH: Coach = {
  id: 'networking',
  builtIn: true,
  name: 'Networking coach',
  purpose: 'Outreach',
  voice: { preset: 'warm' },
  charter: '',
  toolGroups: ['network', 'jobs'],
  reads: ['network', 'jobs'],
  enabled: true,
  schedule: { every: 'weekly', day: 1, time: '09:00' },
  updatedAt: iso(20, 12, 0, 10)
}
const DATADOG = aTarget({ id: 'tgt_dd', company: 'Datadog', status: 'Interviewing', dueOn: '2026-12-08' })
const SAM: Contact = {
  id: 'contact_sam',
  name: 'Sam Patel',
  company: 'Datadog',
  nextStep: { text: 'Ask about the team', due: '2026-12-07' },
  addedAt: AT,
  updatedAt: AT
}
const FOUND: InboxItem = {
  id: 'chat-job-1',
  at: iso(1, 12),
  via: 'chat',
  coach: 'networking',
  kind: 'job',
  company: 'Stripe',
  role: 'Backend Engineer',
  link: 'https://stripe.com/jobs/2'
}

async function setUp(o: { coach?: Coach; prefs?: object; items?: InboxItem[]; chat?: unknown[] } = {}) {
  const rt = fakeRuntime(o.chat ? ({ chat: o.chat } as never) : {})
  const repo = await seededRepo(rt, { targets: [DATADOG] })
  await repo.contacts.put(SAM)
  await repo.coaches.put(o.coach ?? COACH)
  if (o.prefs) await repo.setPrefs(o.prefs)
  for (const i of o.items ?? []) await repo.inbox.put(i)
  const briefings = async () =>
    ((await repo.inbox.all()) as InboxItem[]).filter(
      (i): i is Extract<InboxItem, { kind: 'briefing' }> => i.kind === 'briefing'
    )
  return { rt, repo, briefings }
}

describe('a briefing made on open', () => {
  it('for the latest run with none: Due and Found by code, code’s steps where Claude can’t take turns', async () => {
    const { rt, repo, briefings } = await setUp({ items: [FOUND] })
    expect(await briefOnOpen(repo, rt, NOW)).toBe(1)
    const [{ rev: _rev, ...b }] = await briefings()
    void _rev
    expect(b).toEqual({
      id: 'open-networking-20261130-0900',
      at: NOW.toISOString(),
      via: 'open',
      coach: 'networking',
      kind: 'briefing',
      due: [
        { kind: 'follow-up', contactId: SAM.id, date: '2026-12-07' },
        { kind: 'interview', targetId: DATADOG.id, date: '2026-12-08' }
      ],
      next: [{ action: 'prepInterview', target: DATADOG.id, why: CODE_WHY.prepInterview }],
      found: [FOUND.id]
    })
    // Opening again makes nothing more: the run has its briefing.
    expect(await briefOnOpen(repo, rt, new Date(2026, 11, 4, 11))).toBe(0)
  })

  it('passes the inbox’s own check, code’s whys included', async () => {
    const steps = Object.entries(CODE_WHY).map(([action, why]) =>
      action === 'reviewFacts' ? { action, why } : { action, why, target: DATADOG.id }
    )
    const item = { id: 'open-x', at: NOW.toISOString(), via: 'open', coach: 'networking', kind: 'briefing' }
    const ib = checkInbox([{ ...item, due: [], next: steps, found: [] }], {
      records: [],
      contacts: [SAM],
      targets: [DATADOG],
      paths: [],
      now: NOW
    })
    expect(ib.dropped).toEqual([])
    const [shown] = ib.items
    expect(shown.kind === 'briefing' && shown.next.map((s) => s.why?.text)).toEqual(Object.values(CODE_WHY))
  })

  it('none on a break, for a coach that is off, or before its time', async () => {
    for (const o of [
      { prefs: { breakUntil: 'open' } },
      { coach: { ...COACH, enabled: false } },
      { coach: { ...COACH, updatedAt: iso(4, 9, 0) } }
    ]) {
      const { rt, repo, briefings } = await setUp(o)
      expect(await briefOnOpen(repo, rt, NOW)).toBe(0)
      expect(await briefings()).toEqual([])
    }
  })

  it('quieter mode keeps one Due row and one step', async () => {
    const { rt, repo, briefings } = await setUp({ prefs: { quiet: true } })
    await briefOnOpen(repo, rt, NOW)
    const [b] = await briefings()
    expect(b.due).toHaveLength(1)
    expect(b.next.length).toBeLessThanOrEqual(1)
  })

  it('a scheduled briefing that came later for the same run replaces one not yet done', async () => {
    const made: InboxItem = {
      id: 'open-networking-20261130-0900',
      at: iso(30, 11, 42, 10),
      via: 'open',
      coach: 'networking',
      kind: 'briefing',
      due: [],
      next: [],
      found: []
    }
    const late: InboxItem = { ...made, id: 'sched-20261130-0900-briefing-1', at: iso(1, 8, 0), via: 'schedule' }
    const scheduled = { ...COACH, scheduledTaskId: 'careeros-networking' }
    const { rt, repo, briefings } = await setUp({ coach: scheduled, items: [made, late] })
    expect(await briefOnOpen(repo, rt, NOW)).toBe(0)
    expect((await briefings()).map((b) => b.id)).toEqual([late.id])
  })
})

describe('next steps from Claude, where it can take chat turns', () => {
  const suggest = (steps: Record<string, unknown>[]) => ({ toolCall: { name: 'suggestNext', input: { steps } } })

  it('keeps suggestNext’s steps, each why with its facts marked again; its sentences are never kept', async () => {
    const turn = [
      { text: 'Datadog is the one to prepare for. ' },
      suggest([
        { action: 'prepInterview', target: DATADOG.id, why: 'Prepare for the Datadog interview.' },
        // A date only Claude reports is refused (#541), and a step with no why is not kept.
        { action: 'draftFollowUp', target: DATADOG.id, why: 'The Datadog interview is on Tuesday.' },
        {
          action: 'readFit',
          target: DATADOG.id,
          why: 'You led the migration to usage-based pricing [f:rec_ach_pricing].'
        },
        { action: 'openJob', target: 'tgt_made_up', why: 'It fits.' }
      ])
    ]
    const { rt, repo } = await setUp({ chat: [turn, turn] })
    for (const r of RESUME_RECORDS) await repo.records.put(r)
    const coach = { ...COACH, reads: [...COACH.reads, 'profile' as const] }
    const steps = await briefingSteps(rt, repo, coach, false, NOW, true)
    expect(steps).toEqual([
      { action: 'prepInterview', target: DATADOG.id, why: 'Prepare for the Datadog interview.' },
      {
        action: 'readFit',
        target: DATADOG.id,
        why: 'You led the migration to usage-based pricing [f:rec_ach_pricing].'
      }
    ])
    // Quieter mode keeps one.
    expect(await briefingSteps(rt, repo, coach, true, NOW, true)).toHaveLength(1)
    expect(codeSteps([], ['jobs'])).toEqual([])
  })

  it('none where Claude can’t take chat turns: the caller uses code’s', async () => {
    const { rt, repo } = await setUp()
    expect(await briefingSteps(rt, repo, COACH, false, NOW, true)).toBeNull()
  })
})
