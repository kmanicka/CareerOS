// Every user-facing string From Claude shows (PRD v2.5 5.3, docs/design/2.5/inbox.html).
import type { InboxDrop } from '../../ai/inbox'
import type { CONTACT_STEPS } from '../../model/types'

export const FROM_CLAUDE = 'From Claude'
export const LEDE =
  'Found by Claude in your chat or on a coach’s schedule, and checked by CareerOS. Nothing is saved until you accept it.'

/** Each group's title and the one line that says what Accept does. */
export const GROUP_WORDS = {
  job: { title: 'Jobs found', does: 'Save to Jobs adds the job at To apply.' },
  contactStep: {
    title: 'Contact steps',
    does: 'Add to This week sets it as the contact’s next step. You send anything yourself.'
  },
  resource: { title: 'Resources', does: 'Add to my path adds the link to a learning path on Learn.' },
  note: { title: 'Notes', does: 'Keep marks the note as read. Nothing else changes.' },
  event: { title: 'Events', does: 'Add to Network opens the event, filled in, for you to check and save.' }
} as const

/** Each kind's Accept button. */
export const ACCEPT_WORDS = {
  job: 'Save to Jobs',
  contactStep: 'Add to This week',
  resource: 'Add to my path',
  note: 'Keep',
  event: 'Add to Network'
} as const
export const DISMISS = 'Dismiss'
export const UNDO = 'Undo'
/** The accessible names keep the visible words first (WCAG 2.5.3), then say which item. */
export const named = (action: string, title: string) => `${action}: ${title}`

export const jobTitle = (role: string, company: string) => `${role} · ${company}`
export const postedOn = (day: string) => `Posted ${day}`
export const POSTING_SAYS = 'The posting says:'
export const PAGE_SAYS = 'The page says:'
export const noteFrom = (coach: string | null) => (coach ? `A note from the ${coach}` : 'A note from Claude')
export const fromWhere = (via: string, coach: string | null, day: string) =>
  via === 'chat'
    ? `From your Claude chat, ${day}`
    : coach
      ? `From the ${coach}’s schedule, ${day}`
      : `From a coach’s schedule, ${day}`
export const forPath = (goal: string) => `For ${goal}`
export const PICK_PATH = 'Add to the path'
export const NO_PATH = 'Start a learning path on Learn first, then add this to it.'

/** A contact step, in code's words: Claude picks the kind, never the words. */
export const stepWords = (
  step: (typeof CONTACT_STEPS)[number],
  name: string,
  company: string,
  role: string | undefined
): string =>
  step === 'referral'
    ? `Ask ${name} for a referral at ${company}${role ? ` for the ${role} role` : ''}`
    : step === 'reconnect'
      ? `Reconnect with ${name} at ${company}`
      : step === 'follow-up'
        ? `Follow up with ${name} at ${company}`
        : `Thank ${name} for their help`

/** The line an accepted item becomes, and where to open what it made. */
export const SAVED_JOB = 'Saved to Jobs:'
export const HAD_JOB = 'Already in Jobs:'
export const ADDED_STEP = 'Added to This week:'
export const addedTo = (goal: string) => `Added to ${goal}:`
export const ADDED_EVENT = 'Added to Network:'
export const KEPT_NOTE = 'Kept:'
export const OPEN_IT = 'Open it'
export const openIt = (title: string) => `Open it: ${title}`

/** The toasts. */
export const savedJob = (company: string) => `Saved the ${company} job to Jobs. You can also remove it there.`
export const hadJob = (company: string) => `The ${company} job is already in Jobs.`
export const addedStep = (name: string) => `Added the step with ${name} to This week.`
export const addedResource = (title: string, goal: string) => `Added ${title} to ${goal}.`
export const addedEvent = (name: string) => `Added ${name} to Network.`
export const KEPT = 'Kept the note.'
export const dismissed = (title: string) => `Dismissed ${title}.`

/** Why an Accept didn't go through. */
export const PATH_FULL = 'That path has as many links as it can hold. Remove one on Learn, then try again.'
export const GONE = 'What this item names is no longer in CareerOS. Dismiss it.'

/** A fact chip's state words. */
export const UNCONFIRMED = 'waiting for your OK'
export const CONFIRMED = 'Confirmed'

export const PART_LEFT_OUT = 'Part of this was left out. See why.'
export const itemsLeftOut = (n: number) =>
  n === 1 ? '1 item from Claude was left out. See why.' : `${n} items from Claude were left out. See why.`
/** Deletes the items left out whole; they could never show. */
export const DISMISS_LEFT_OUT = 'Dismiss them'
export const DROP_WORDS: Record<InboxDrop, string> = {
  'too-big': 'An item was too long for CareerOS to check.',
  shape: 'An item wasn’t in a shape CareerOS can check.',
  link: 'An item’s link didn’t start with https://, so CareerOS couldn’t show where it came from.',
  missing: 'An item named a contact or a job that isn’t in CareerOS.',
  claims: 'Every sentence of a note failed the check against your facts.'
}

// ───────── A coach's briefing (#538, PRD v2.5 9.3, 9.4)
/** A coach's name as a request or a sentence names it: "Networking coach", "System design prep coach". */
export const asCoach = (name: string) => (/\bcoach$/i.test(name.trim()) ? name.trim() : `${name.trim()} coach`)
export const yourBriefing = (weekday: string) => `Your ${weekday} briefing`
export const onItsSchedule = (when: string) => `${when} · on its schedule`
export const A_COACH = 'A coach'
export const SINCE = 'Since last time'
export const DUE = 'Due'
export const NEXT_STEPS = 'Next steps'
export const NEXT_PICKED = 'You picked this.'
export const FOUND = 'Found'
export const BRIEF_SOURCE = 'Claude wrote this on your schedule, and CareerOS checked it against your facts.'
/** A briefing CareerOS made when it opened (#539). */
export const onOpening = (when: string) => `${when} · when you opened CareerOS`
export const OPEN_SOURCE =
  'CareerOS made this when you opened it, as the schedule hadn’t run. Anything Claude wrote in it was checked against your facts.'
/** Why each of code's next steps, in a briefing made on open (#539). They name nothing about the person. */
export const CODE_WHY = {
  reviewFacts: 'A resume rests on facts that are still waiting for a check.',
  draftFollowUp: 'A follow-up on this application is due.',
  prepInterview: 'There is an interview to get ready for.',
  readFit: 'This job’s fit hasn’t been read yet.',
  openJob: 'This job has a next step waiting.'
}
export const DONE_BRIEFING = 'Done with this briefing'
export const staysOn = (coach: string) => `It stays on the ${asCoach(coach)}’s page.`
export const doneBriefing = (coach: string) => `Done. The briefing stays on the ${asCoach(coach)}’s page.`

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** "a, b and c". */
const andList = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/** Since last time, from counts and the jobs moved (named when there are one or two): code's words, never Claude's. */
export function sinceWords(s: {
  saved: number
  moved: { company?: string; to: string }[]
  confirmed: number
  steps: number
  logged: number
}): string {
  const named = s.moved.length <= 2 && s.moved.every((m) => m.company)
  const parts = [
    s.saved && `saved ${plural(s.saved, 'job')}`,
    s.moved.length &&
      (named
        ? andList(s.moved.map((m) => `moved ${m.company} to ${m.to}`))
        : `moved ${plural(s.moved.length, 'job')} to a new stage`),
    s.confirmed && `confirmed ${plural(s.confirmed, 'fact')}`,
    s.steps && `ticked off ${plural(s.steps, 'plan step')}`,
    s.logged && `logged ${plural(s.logged, 'conversation')} with your contacts`
  ].filter((p): p is string => !!p)
  return parts.length ? `You ${andList(parts)}.` : 'Nothing changed in CareerOS since the last briefing.'
}

/** A Due row, in code's words: dates, never a count of days (design question 6). */
export const followUpWith = (name: string, company?: string) =>
  `Follow up with ${name}${company ? ` at ${company}` : ''}`
export const interviewFor = (job: string) => `Interview: ${job}`
export const deadlineFor = (job: string) => `Deadline: ${job}`
export const dueOn = (when: string) => `Due ${when}`
export const DRAFT_FOLLOW_UP = 'Draft a follow-up'
export const PREPARE = 'Prepare'
export const draftFor = (name: string) => `Draft a follow-up to ${name}`
export const prepareFor = (job: string) => `Prepare for ${job}`

/** Found: what the run added, each waiting in From Claude. */
export function foundWords(n: { job: number; resource: number; event: number; other: number }): string {
  const parts = [
    n.job && plural(n.job, 'posting'),
    n.resource && plural(n.resource, 'resource'),
    n.event && plural(n.event, 'event'),
    n.other && plural(n.other, 'other item')
  ].filter((p): p is string => !!p)
  return `${andList(parts)}, each waiting under From Claude.`
}

/** A scheduled run that left no briefing (PRD v2.5 9.4). CareerOS can't see why: it never guesses. */
export const missedTitle = (weekday: string, coach: string) =>
  `Your ${weekday} briefing from the ${asCoach(coach)} didn’t run.`
export const MISSED_WHY =
  'It didn’t leave a reason. A schedule runs only while the Claude desktop app is open; if the app was closed, the run happens when it next opens.'
export const missedInARow = (coach: string) => `The ${asCoach(coach)}’s briefing hasn’t run three times in a row.`
export const IN_A_ROW_WHY =
  'CareerOS won’t say so again until a briefing arrives. Check the task in Claude’s scheduled tasks, or stop the schedule.'
export const runNow = (coach: string) => `Run my CareerOS ${asCoach(coach)} schedule now`
export const COPY_RUN_NOW = 'Copy a prompt to run it now'
export const CHECK_SCHEDULE = 'Check the schedule'
export const NOT_NOW = 'Not now'
export const COPIED = 'Copied. Paste it into a Claude chat.'
export const copyByHand = (text: string) => `Couldn’t copy. Type this in a Claude chat: “${text}”`

/** Before anything has ever been in From Claude. */
export const NOTHING_YET = 'Nothing from Claude yet'
export const EXAMPLE_PROMPT = 'Use CareerOS to find jobs like the ones I saved, posted this week'
export const NOTHING_YET_BODY = `Ask Claude in a chat, for example “${EXAMPLE_PROMPT}”. What it finds waits here for you to accept.`
export const COPY_PROMPT = 'Copy that prompt'

/**
 * A desktop notification for a new briefing (#540, docs/design/2.5/inbox.html section 5). It says that something
 * arrived, never what is in it: it can show on a locked screen. The coach is named only by its built-in name.
 */
export const briefingNotice = (weekday: string, coach: string | null) =>
  `Your ${weekday} briefing is here.${coach ? ` From the ${asCoach(coach)}.` : ''} Open CareerOS to read it.`
