import { newId } from '../../model/ids'
import { isBuiltInCoach, type Coach, type CoachToolGroup, type COACH_READS } from '../../model/types'
import { COACH_LIMITS } from '../../runtime/limits'
import { BUILT_IN } from './coaches'
import { DAYS, PROBLEM, TEMPLATE_TEXT } from './copy'
import { timeWords } from './list'

type Read = (typeof COACH_READS)[number]
export type How = 'off' | 'daily' | 'weekly'

/** What the editor's form holds (PRD v2.5 6.2 and 9.1): a coach's words, tools, reads and the schedule picked. */
export interface Draft {
  name: string
  purpose: string
  preset: Coach['voice']['preset']
  words: string
  charter: string
  toolGroups: CoachToolGroup[]
  reads: Read[]
  how: How
  /** 0 Sunday to 6 Saturday. */
  day: number
  /** 'HH:MM'. */
  time: string
}

export const draftOf = (c: Coach): Draft => ({
  name: c.name,
  purpose: c.purpose,
  preset: c.voice.preset,
  words: c.voice.words ?? '',
  charter: c.charter,
  toolGroups: [...c.toolGroups],
  reads: [...c.reads],
  how: c.schedule?.every ?? 'off',
  day: c.schedule?.every === 'weekly' ? c.schedule.day : 1,
  time: c.schedule?.time ?? '09:00'
})

/** A starting point for a new coach (PRD v2.5 6.2): four for a US tech search, and Blank. */
export interface Template {
  id: keyof typeof TEMPLATE_TEXT
  draft: Draft
}
const template = (
  id: keyof typeof TEMPLATE_TEXT,
  preset: Draft['preset'],
  toolGroups: CoachToolGroup[],
  reads: Read[]
): Template => {
  // Blank starts with no name and no purpose: its card's words say what it is.
  const { name, purpose, charter } = id === 'blank' ? { name: '', purpose: '', charter: '' } : TEMPLATE_TEXT[id]
  return {
    id,
    draft: { name, purpose, preset, words: '', charter, toolGroups, reads, how: 'off', day: 1, time: '09:00' }
  }
}
export const TEMPLATES: Template[] = [
  template('systemDesign', 'peer', ['interview', 'learn', 'jobs'], ['profile', 'jobs', 'learning']),
  template('coding', 'peer', ['interview', 'learn', 'plans'], ['profile', 'learning']),
  template('comp', 'direct', ['offers', 'jobs'], ['profile', 'jobs', 'offers']),
  template('recruiter', 'warm', ['interview', 'jobs', 'drafts'], ['profile', 'jobs']),
  template('blank', 'warm', [], [])
]

export type FieldKey = 'name' | 'purpose' | 'words' | 'charter' | 'tools'

/**
 * What stops a save, field by field, in the order the page shows them (PRD v2.5 6.2): a name of 2 to 40 characters
 * that no other coach has, what it's for in one line up to 120, the voice and charter under their limits, and at
 * least one tool group. `others` is every other coach.
 */
export function problemsOf(d: Draft, others: readonly Coach[]): Partial<Record<FieldKey, keyof typeof PROBLEM>> {
  const out: Partial<Record<FieldKey, keyof typeof PROBLEM>> = {}
  const name = d.name.trim()
  if (name.length < 2 || name.length > COACH_LIMITS.name) out.name = 'nameLength'
  else if (others.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) out.name = 'nameTaken'
  const purpose = d.purpose.trim()
  if (!purpose) out.purpose = 'purposeEmpty'
  else if (purpose.length > COACH_LIMITS.purpose || /\n/.test(purpose)) out.purpose = 'purposeLong'
  if (d.words.trim().length > COACH_LIMITS.voice) out.words = 'wordsLong'
  if (d.charter.trim().length > COACH_LIMITS.charter) out.charter = 'charterLong'
  if (d.toolGroups.length === 0) out.tools = 'toolsNone'
  return out
}

/**
 * The record a save writes. A schedule Claude has set up (it has a task id) stays as it is: the editor changes it only
 * by a request to Claude. Otherwise the schedule picked is kept as asked for, and is not scheduled until Claude writes
 * the task's id back (PRD v2.5 9.2).
 */
export function coachFrom(d: Draft, base: Coach | null, now: string): Coach {
  const from: Pick<Coach, 'id' | 'enabled' | 'updatedAt' | 'schedule' | 'scheduledTaskId'> = base ?? {
    id: newId('coach'),
    enabled: true,
    updatedAt: now
  }
  const words = d.words.trim()
  const c: Coach = {
    ...from,
    name: d.name.trim(),
    purpose: d.purpose.trim(),
    voice: words ? { preset: d.preset, words } : { preset: d.preset },
    charter: d.charter.trim(),
    toolGroups: d.toolGroups,
    reads: d.reads,
    updatedAt: now
  }
  delete c.schedule
  if (from.scheduledTaskId) return { ...c, schedule: from.schedule }
  if (d.how === 'daily') return { ...c, schedule: { every: 'daily', time: d.time } }
  if (d.how === 'weekly') return { ...c, schedule: { every: 'weekly', day: d.day, time: d.time } }
  return c
}

/** A built-in coach back to how CareerOS ships it; its on/off and schedule stay (PRD v2.5 6.2). */
export function resetOf(c: Coach, now: string): Coach {
  if (!isBuiltInCoach(c.id)) return c
  const { schedule, scheduledTaskId } = c
  return {
    ...BUILT_IN[c.id],
    enabled: c.enabled,
    ...(schedule ? { schedule } : {}),
    ...(scheduledTaskId ? { scheduledTaskId } : {}),
    ...(c.rev !== undefined ? { rev: c.rev } : {}),
    updatedAt: now
  }
}

/** Whether Claude has set up this coach's schedule (it wrote the task's id back, PRD v2.5 9.2). */
export const isScheduled = (c: Coach) => !!(c.schedule && c.scheduledTaskId)

/** "every Monday at 9:00", or "every day at 9:00". */
export const whenWords = (how: How, day: number, time: string) =>
  `every ${how === 'daily' ? 'day' : DAYS[day]} at ${timeWords(time)}`

/** The coach as the request names it: "Networking coach", "System design prep coach". */
export const coachWords = (name: string) => (/\bcoach$/i.test(name.trim()) ? name.trim() : `${name.trim()} coach`)

/** The next time a schedule runs, after `now`, in local time. */
export function nextRun(s: NonNullable<Coach['schedule']>, now: Date): Date {
  const [h, m] = s.time.split(':').map(Number)
  const at = new Date(now)
  at.setHours(h, m, 0, 0)
  if (s.every === 'daily') {
    if (at <= now) at.setDate(at.getDate() + 1)
    return at
  }
  at.setDate(at.getDate() + ((s.day - at.getDay() + 7) % 7))
  if (at <= now) at.setDate(at.getDate() + 7)
  return at
}
