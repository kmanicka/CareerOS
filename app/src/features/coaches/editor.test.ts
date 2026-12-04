// The coach editor's logic (#521, PRD v2.5 6.2 and 9.1): templates, validation, the record a save writes, Reset to
// default, and the schedule's words.
import { describe, expect, it } from 'vitest'
import { CoachSchema } from '../../model/schemas'
import type { Coach } from '../../model/types'
import { BUILT_IN } from './coaches'
import { timeValue, timeWords } from './list'
import {
  TEMPLATES,
  coachFrom,
  coachWords,
  draftOf,
  isScheduled,
  nextRun,
  problemsOf,
  resetOf,
  whenWords,
  type Draft
} from './editor'
import { scheduleRequest, stopRequest } from './copy'

const AT = '2026-12-03T10:00:00.000Z'
const draft = (over: Partial<Draft> = {}): Draft => ({ ...TEMPLATES[0].draft, ...over })
const own = (over: Partial<Coach> = {}): Coach => ({ ...coachFrom(draft(), null, AT), id: 'coach_1', ...over })

describe('templates', () => {
  it('offers four US tech templates and Blank, each of which saves as a valid coach once it has tools and a name', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(['systemDesign', 'coding', 'comp', 'recruiter', 'blank'])
    for (const t of TEMPLATES.slice(0, 4)) {
      expect(problemsOf(t.draft, [])).toEqual({})
      expect(CoachSchema.safeParse(coachFrom(t.draft, null, AT)).success).toBe(true)
    }
    const blank = TEMPLATES[4].draft
    expect(blank).toMatchObject({ name: '', purpose: '', charter: '', toolGroups: [], reads: [] })
    expect(Object.keys(problemsOf(blank, []))).toEqual(['name', 'purpose', 'tools'])
  })

  it('asks for figures only from the person and the posting, and never claims practice that was not logged', () => {
    const [, coding, comp] = TEMPLATES
    expect(coding.draft.charter).toContain("never say I solved something I didn't log")
    expect(comp.draft.charter).toContain('Use figures only from me and the posting')
  })
})

describe('problemsOf', () => {
  it('checks the name, what it is for, the voice, the charter and the tools', () => {
    expect(problemsOf(draft({ name: ' a ' }), [])).toEqual({ name: 'nameLength' })
    expect(problemsOf(draft({ name: 'x'.repeat(41) }), [])).toEqual({ name: 'nameLength' })
    expect(problemsOf(draft({ purpose: '  ' }), [])).toEqual({ purpose: 'purposeEmpty' })
    expect(problemsOf(draft({ purpose: 'x'.repeat(121) }), [])).toEqual({ purpose: 'purposeLong' })
    expect(problemsOf(draft({ purpose: 'one\ntwo' }), [])).toEqual({ purpose: 'purposeLong' })
    expect(problemsOf(draft({ words: 'x'.repeat(301) }), [])).toEqual({ words: 'wordsLong' })
    expect(problemsOf(draft({ charter: 'x'.repeat(1501) }), [])).toEqual({ charter: 'charterLong' })
    expect(problemsOf(draft({ toolGroups: [] }), [])).toEqual({ tools: 'toolsNone' })
  })

  it('wants a name no other coach has, built-in ones included, whatever its case', () => {
    expect(problemsOf(draft({ name: 'networking COACH' }), [BUILT_IN.networking])).toEqual({ name: 'nameTaken' })
    expect(problemsOf(draft(), [])).toEqual({})
  })
})

describe('coachFrom', () => {
  it('makes a new coach of the person’s own, on, with trimmed words and no empty voice words', () => {
    const c = coachFrom(draft({ name: ' Prep ', words: '  ' }), null, AT)
    expect(c.id).toMatch(/^coach_/)
    expect(c).toMatchObject({ name: 'Prep', enabled: true, voice: { preset: 'peer' }, updatedAt: AT })
    expect(c.voice.words).toBeUndefined()
    expect(c.builtIn).toBeUndefined()
  })

  it('keeps a schedule picked as asked for, without a task id, so it is not scheduled', () => {
    const weekly = coachFrom(draft({ how: 'weekly', day: 4, time: '08:00' }), null, AT)
    expect(weekly.schedule).toEqual({ every: 'weekly', day: 4, time: '08:00' })
    expect(isScheduled(weekly)).toBe(false)
    expect(coachFrom(draft({ how: 'daily' }), null, AT).schedule).toEqual({ every: 'daily', time: '09:00' })
    expect(coachFrom(draft({ how: 'off' }), own({ schedule: weekly.schedule }), AT).schedule).toBeUndefined()
  })

  it('leaves a schedule Claude set up as it is: only a request to Claude changes it', () => {
    const set = own({ schedule: { every: 'daily', time: '07:00' }, scheduledTaskId: 'task_1', rev: 3 })
    const c = coachFrom(draft({ how: 'off', name: 'Renamed' }), set, AT)
    expect(c).toMatchObject({ id: 'coach_1', name: 'Renamed', scheduledTaskId: 'task_1', rev: 3 })
    expect(c.schedule).toEqual({ every: 'daily', time: '07:00' })
    expect(isScheduled(c)).toBe(true)
  })

  it('keeps an edited built-in coach built-in, with its hello and starters', () => {
    const c = coachFrom({ ...draftOf(BUILT_IN.interview), charter: 'Mock loops only.' }, BUILT_IN.interview, AT)
    expect(c).toMatchObject({ id: 'interview', builtIn: true, charter: 'Mock loops only.' })
    expect(c.starters).toEqual(BUILT_IN.interview.starters)
    expect(CoachSchema.safeParse(c).success).toBe(true)
  })
})

describe('resetOf', () => {
  it('puts a built-in coach back to its default, keeping on/off, its schedule and its save count', () => {
    const edited: Coach = {
      ...BUILT_IN.networking,
      name: 'My networking',
      charter: 'Mine',
      toolGroups: ['network'],
      enabled: false,
      schedule: { every: 'weekly', day: 1, time: '09:00' },
      scheduledTaskId: 'task_1',
      rev: 2,
      updatedAt: AT
    }
    expect(resetOf(edited, AT)).toEqual({
      ...BUILT_IN.networking,
      enabled: false,
      schedule: edited.schedule,
      scheduledTaskId: 'task_1',
      rev: 2,
      updatedAt: AT
    })
  })
})

describe('the schedule’s words', () => {
  it('writes the request to give Claude, naming the coach once', () => {
    expect(scheduleRequest(coachWords('Networking coach'), whenWords('weekly', 1, '09:00'))).toBe(
      'Schedule my CareerOS Networking coach every Monday at 9:00 AM'
    )
    expect(scheduleRequest(coachWords('System design prep'), whenWords('daily', 1, '17:00'))).toBe(
      'Schedule my CareerOS System design prep coach every day at 5:00 PM'
    )
    expect(stopRequest(coachWords('Networking coach'))).toBe('Stop my CareerOS Networking coach schedule')
  })

  it('finds the next run, later today or on the next such day', () => {
    const now = new Date(2026, 11, 3, 10, 0) // Thursday
    expect(nextRun({ every: 'daily', time: '17:00' }, now)).toEqual(new Date(2026, 11, 3, 17, 0))
    expect(nextRun({ every: 'daily', time: '09:00' }, now)).toEqual(new Date(2026, 11, 4, 9, 0))
    expect(nextRun({ every: 'weekly', day: 1, time: '09:00' }, now)).toEqual(new Date(2026, 11, 7, 9, 0))
    expect(nextRun({ every: 'weekly', day: 4, time: '09:00' }, now)).toEqual(new Date(2026, 11, 10, 9, 0))
    expect(nextRun({ every: 'weekly', day: 4, time: '12:00' }, now)).toEqual(new Date(2026, 11, 3, 12, 0))
  })
})

describe('schedule times in words (#591)', () => {
  it('shows US 12-hour times and turns them back into the stored 24-hour time', () => {
    const cases: [string, string][] = [
      ['00:00', '12:00 AM'],
      ['07:00', '7:00 AM'],
      ['09:30', '9:30 AM'],
      ['12:00', '12:00 PM'],
      ['17:00', '5:00 PM'],
      ['23:45', '11:45 PM']
    ]
    for (const [stored, words] of cases) {
      expect(timeWords(stored)).toBe(words)
      expect(timeValue(words)).toBe(stored)
    }
  })
})
