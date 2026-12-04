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
export const fromWhere = (via: 'chat' | 'schedule', coach: string | null, day: string) =>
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
