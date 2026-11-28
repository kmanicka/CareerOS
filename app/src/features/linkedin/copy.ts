import type { ListSection } from './folio/types'

// Every user-facing string the LinkedIn import and the LinkedIn edits panel show.

// Reading a profile
export const SIGN_IN_MESSAGE = "Sign in to LinkedIn in the Claude app's browser, then try again."
export const STOPPED = 'Stopped.'
export const READING_SECTION: Record<ListSection, string> = {
  experience: 'Reading experience…',
  education: 'Reading education…',
  skills: 'Reading skills…',
  certifications: 'Reading licenses and certifications…'
}
export const PROFILE_NOT_OPENED = "Couldn't open that LinkedIn profile. Check the link, then try again."
export const NOT_YOUR_PROFILE =
  "That isn't your own LinkedIn profile, so CareerOS didn't read it. It reads only your own: open LinkedIn in the Claude app's browser signed in as yourself, then add the link to your profile."
export const LIST_TIMED_OUT = "LinkedIn didn't show this list in time."
export const SOURCE_NAME = 'LinkedIn profile'

// Edits
export const NEED_LINKEDIN = 'Import your LinkedIn profile first, or paste your current headline and About here.'
export const NEED_TARGET = "Add a job you're aiming for first."
export const CHANGED = 'Your LinkedIn text has changed since these were written.'
export const FOOTNOTE = 'Applying these to LinkedIn for you is coming in an update.'
export const GONE = 'Your profile no longer supports this. Write the edits again before using it.'
export const COPY_FAILED = "Copy didn't work. Select the text and copy it yourself."

// EditsPanel
export const HEADLINE = 'Headline'
export const HEADLINE_NOUN = 'headline'
export const ABOUT = 'About'
export const DESCRIPTION_NOUN = 'description'
export const positionName = (title: string, organization: string) => `${title} at ${organization}`
export const RESTS_ON = 'What this rests on'
export const CONFIRM = 'Confirm'
export const CONFIRM_BEFORE_USING = 'Confirm before using'
export const COPY = 'Copy'
export const COPIED = 'Copied'
export const copyLabel = (copied: boolean, name: string) => `${copied ? COPIED : COPY}: ${name}`
export const proposedText = (noun: string) => `Proposed ${noun} text`
export const CURRENT_HEADLINE = 'Your current headline'
export const CURRENT_ABOUT = 'Your current About'
export const SAVE_PASTED = 'Save your LinkedIn text'
export const SAVE = 'Save'
export const LINKEDIN = 'LinkedIn'
export const INTRO =
  'Claude proposes new wording for your headline, About and positions, aimed at the jobs you are going for, from your profile only. You copy what you want into LinkedIn yourself.'
export const WRITE_AGAIN = 'Write again'
export const WRITE_EDITS = 'Write edits for my target jobs'
export const droppedEdits = (n: number) =>
  `${n} ${n === 1 ? 'edit' : 'edits'} Claude suggested ${n === 1 ? 'was' : 'were'} left out because your profile doesn't support ${n === 1 ? 'it' : 'them'}.`
export const EDITS_LIST = 'LinkedIn edits'
