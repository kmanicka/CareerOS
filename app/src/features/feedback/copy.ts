import type { FeedbackKind } from './issueUrl'

// Every user-facing string the feedback screen shows.

/** The kind in words. It is also the first line of the issue, because GitHub drops the labels for most people. */
export const KIND_LABELS: Record<FeedbackKind, string> = {
  idea: 'An idea',
  problem: 'Something went wrong',
  praise: 'Something worked well'
}

export const HEADING = 'Feedback'
export const INTRO =
  'Tell the maker what you think. You will see exactly what is sent before anything leaves your browser.'
export const KIND_LEGEND = 'What kind of note is this?'
export const NOTE_LABEL = 'Your note'
export const PREVIEW_HEADING = 'This is exactly what will be sent'
export const PREVIEW_EMPTY = 'Your note will appear here as you type.'
export const PUBLIC_WARNING =
  "This opens a public GitHub issue page with your note in its address, so GitHub receives the note when the page opens. Don't include anything private."
export const NEEDS_ACCOUNT = "You'll need a GitHub account. Nothing from your profile, jobs or resumes is included."
export const CUT_NOTE = 'Long notes are cut at 4,000 characters.'
export const OPEN_GITHUB = 'Open GitHub to send'
export const OPENED = 'GitHub opened in your browser. Press Submit there to post it.'
export const WRITE_ANOTHER = 'Write another'
