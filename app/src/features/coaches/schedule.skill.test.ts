// The CareerOS skill schedules a coach (#537, PRD v2.5 9.2) by following the plugin's schedule.md: it finds the coach
// the editor saved, creates the task and writes `schedule` and `scheduledTaskId` back. What it writes must be what the
// editor and the Coaches tab read, and a run's briefing must pass the inbox's checks. Drift fails here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkInbox } from '../../ai/inbox'
import { ConflictError } from '../../model/errors'
import { createRepo } from '../../model/repo'
import { CoachSchema, InboxItemSchema } from '../../model/schemas'
import { COACH_READS, type Coach, type Contact } from '../../model/types'
import { AT, aTarget, fakeRuntime } from '../../test/builders'
import { BUILT_IN } from './coaches'
import { DAYS, scheduleRequest, stopRequest } from './copy'
import { coachFrom, coachWords, draftOf, isScheduled, whenWords } from './editor'
import { scheduleWords } from './list'

const skill = join(__dirname, '../../../../plugin/careeros/skills/careeros')
const md = readFileSync(join(skill, 'schedule.md'), 'utf8')
const block = (name: string) =>
  md.match(
    new RegExp(`<!-- ${name}:start -->\\s*\`\`\`(?:json)?\\n([\\s\\S]*?)\\n\\s*\`\`\`\\s*<!-- ${name}:end -->`)
  )?.[1] ?? ''
const writeBack = JSON.parse(block('coach-writeback')) as Pick<Coach, 'schedule' | 'scheduledTaskId'>
const runPrompt = block('run-prompt')

// The Networking coach as the editor saves it once the person picks Mondays at 9:00 AM (no task id yet).
const saved = (): Coach => ({
  ...coachFrom({ ...draftOf(BUILT_IN.networking), how: 'weekly', day: 1, time: '09:00' }, BUILT_IN.networking, AT),
  rev: 3
})
/** What schedule.md step 7 writes: the document as read, with the schedule, the task's id and one more rev. */
const scheduled = (c: Coach): Coach => ({ ...c, ...writeBack, updatedAt: AT, rev: (c.rev ?? 0) + 1 })
/** What a stop writes: the document without either field, and one more rev. */
const stopped = (c: Coach): Coach => {
  const { schedule: _s, scheduledTaskId: _t, ...rest } = c
  return { ...rest, updatedAt: AT, rev: (c.rev ?? 0) + 1 }
}

describe('the requests the editor gives', () => {
  it('are the ones schedule.md answers', () => {
    const name = coachWords(BUILT_IN.networking.name)
    expect(md).toContain(`"${scheduleRequest(name, whenWords('weekly', 1, '09:00'))}"`)
    expect(md).toContain(`"${scheduleRequest(coachWords(BUILT_IN.career.name), whenWords('daily', 0, '07:00'))}"`)
    expect(md).toContain(`"${stopRequest(name)}"`)
  })

  it('number the days as the app and cron do, Sunday 0', () => {
    expect(DAYS[0]).toBe('Sunday')
    expect(md).toContain('`day` 0 for Sunday to 6 for Saturday')
    expect(md).toContain(`"every ${DAYS[1]} at 9:00 AM" is \`0 9 * * 1\``)
  })
})

describe('the schedule written back to the coach', () => {
  it('is the shape the editor saves, so the coach shows Scheduled', () => {
    const before = saved()
    expect(isScheduled(before)).toBe(false)
    expect(writeBack.schedule).toEqual(before.schedule)
    const after = scheduled(before)
    expect(CoachSchema.safeParse(after).error).toBeUndefined()
    expect(isScheduled(after)).toBe(true)
    expect(scheduleWords(after)).toBe('Mondays 9:00 AM')
    // A later save in the editor keeps a schedule Claude set up.
    expect(coachFrom({ ...draftOf(after), how: 'off' }, after, AT)).toMatchObject(writeBack)
  })

  it('and a stop clears both fields, so it shows Not scheduled and the editor offers Off', () => {
    const after = stopped(scheduled(saved()))
    expect(CoachSchema.safeParse(after).error).toBeUndefined()
    expect(isScheduled(after)).toBe(false)
    expect(scheduleWords(after)).toBeNull()
    expect(draftOf(after).how).toBe('off')
  })

  it('bumps rev, so an editor open on the old copy can’t save over the task id', async () => {
    const rt = fakeRuntime()
    const repo = createRepo(rt.store)
    await repo.coaches.put(saved())
    const read = (await repo.coaches.get('networking'))!
    // The skill's write, through ArtifactData: the whole document as read, with one more rev.
    await rt.store.put('coaches', 'networking', scheduled(read))
    await expect(repo.coaches.put({ ...read, charter: 'Shorter steps.' })).rejects.toBeInstanceOf(ConflictError)
    expect(await repo.coaches.get('networking')).toMatchObject(writeBack)
  })
})

describe('the run prompt', () => {
  it('names every read a coach may have, and the collections behind each', () => {
    for (const r of COACH_READS) expect(runPrompt, r).toContain(`   - ${r}: `)
    for (const c of ['records_0', 'targets_0', 'fitReads_0', 'contacts', 'interactions', 'events', 'learningPaths'])
      expect(runPrompt, c).toContain(c)
    expect(runPrompt).toContain('learnLog')
  })

  it('checks the break, the coach and its task id before it writes, and leaves Since last time to CareerOS', () => {
    const at = (s: string) => runPrompt.indexOf(s)
    expect(at('breakUntil')).toBeGreaterThan(0)
    expect(at('scheduledTaskId is not <task-id>')).toBeGreaterThan(at('breakUntil'))
    expect(at('6. Write.')).toBeGreaterThan(at('scheduledTaskId is not <task-id>'))
    expect(runPrompt).toContain('Leave out since')
  })
})

describe('a run’s briefing', () => {
  const item = JSON.parse(block('run-example')) as Record<string, unknown>

  it('fits the strict schema, comes from the schedule and has no since', () => {
    expect(InboxItemSchema.safeParse(item).error).toBeUndefined()
    expect(item).toMatchObject({ via: 'schedule', kind: 'briefing', coach: 'networking' })
    expect(item).not.toHaveProperty('since')
  })

  it('shows whole, with every step and code’s Due, for a person who has that contact and job', () => {
    const out = checkInbox([item], {
      records: [],
      contacts: [
        {
          id: 'contact_priya',
          name: 'Priya Shah',
          company: 'Stripe',
          nextStep: { text: 'Follow up', due: '2026-12-09' },
          addedAt: AT,
          updatedAt: AT
        } as Contact
      ],
      targets: [aTarget({ id: 'tgt_stripe', company: 'Stripe', role: 'Senior Backend Engineer' })],
      paths: [],
      now: new Date('2026-12-07T18:00:00Z')
    })
    expect(out.dropped).toEqual([])
    const [b] = out.items
    expect(b.kind === 'briefing' && [b.due.length, b.next.length, b.leftOut]).toEqual([1, 2, []])
  })
})
