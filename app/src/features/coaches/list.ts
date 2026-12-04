import { runsOf } from '../../domain/briefings'
import { localDay } from '../../domain/days'
import { onBreak } from '../../domain/pace'
import { isBuiltInCoach, type Coach, type CoachId, type ConversationHead, type Prefs } from '../../model/types'
import { DAILY, GROUP_WORDS, READ_WORDS, WEEKDAYS } from './copy'

/** "09:00" as "9:00" (design question 3 keeps the PRD's 24-hour times). */
/** A stored 24-hour "HH:MM" time as US readers say it: "09:00" is "9:00 AM", "17:30" is "5:30 PM" (#591). */
export const timeWords = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** timeWords turned back into the stored "HH:MM": "9:00 AM" is "09:00", "12:00 PM" is "12:00". */
export const timeValue = (words: string) => {
  const [, h, m, ap] = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(words) ?? []
  if (!h) return words
  const hour = (Number(h) % 12) + (ap === 'PM' ? 12 : 0)
  return `${String(hour).padStart(2, '0')}:${m}`
}

/**
 * A coach's schedule in words, or null when it has none. A schedule only asked for (no task id yet) isn't one: it runs
 * once Claude has set it up and written the task's id back (PRD v2.5 9.2).
 */
export const scheduleWords = (c: Pick<Coach, 'schedule' | 'scheduledTaskId'>): string | null =>
  c.scheduledTaskId ? askedWords(c.schedule) : null

/** A schedule as asked for, scheduled or not: "Mondays 9:00", "Every day 9:00". */
export function askedWords(s: Coach['schedule']): string | null {
  if (!s) return null
  return `${s.every === 'daily' ? DAILY : WEEKDAYS[s.day]} ${timeWords(s.time)}`
}

/** A list in words with the first letter a capital: "Profile, jobs, network". Empty when there is nothing. */
const listWords = (words: readonly string[]) => {
  const text = words.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const toolWords = (c: Coach) => listWords(c.toolGroups.map((g) => GROUP_WORDS[g]))
export const readWords = (c: Coach) => listWords(c.reads.map((r) => READ_WORDS[r]))

/** A date as the Coaches page writes it: "Tue, Dec 1". */
export const dateWords = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** The person's own coaches, out of every coach. */
export const ownCoaches = (coaches: readonly Coach[]) => coaches.filter((c) => !isBuiltInCoach(c.id))

/** The Career coach can't be turned off: it leads when no other coach fits (PRD v2.5 6.1). */
export const alwaysOn = (id: CoachId) => id === 'career'

/** The conversations whose next message goes to this coach, most recent first. */
export const conversationsWith = (id: CoachId, heads: readonly ConversationHead[]) =>
  heads.filter((h) => h.coach === id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

/**
 * A coach's briefings (#538): its newest, the runs that left none, and whether a break pauses them (PRD v2.5 9.4), as
 * it does for a schedule that runs when CareerOS opens (#539).
 */
export function briefingsFor(
  c: Coach,
  briefings: readonly { at: string; coach?: string }[],
  prefs: Pick<Prefs, 'breakUntil' | 'backFrom'> | null,
  now = new Date()
) {
  const p = prefs ?? {}
  return { runs: runsOf(c, briefings, p, now), paused: !!c.schedule && onBreak(p, localDay(now)) }
}
