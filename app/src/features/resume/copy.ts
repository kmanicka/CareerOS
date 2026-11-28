// Every user-facing string the tailored resume and its download show.

export const NEED_FIT = 'Read the fit first.'
export const NEED_FIT_FIRST = 'Read the fit first.'

// ResumePanel
/** One count at the top of the resume, in place of a tag on every line. */
export const yourWordsCount = (n: number) =>
  `${n} ${n === 1 ? 'line rests' : 'lines rest'} on facts in your own words. Read ${n === 1 ? 'it' : 'them'} once more before you send.`
export const unconfirmedCount = (n: number) =>
  `${n} ${n === 1 ? "line rests on a fact you haven't" : "lines rest on facts you haven't"} confirmed`
export const TAILORED_RESUME = 'Tailored resume'
export const INTRO =
  'Claude writes lines for this job from your profile only. You check each one before it goes anywhere.'
export const WRITE_RESUME = 'Write resume'
export const DOWNLOAD = 'Download'
export const WRITE_AGAIN = 'Write it again'
export const COMPARE = 'Compare with the previous version'
export const droppedLines = (n: number) =>
  `${n} ${n === 1 ? 'line' : 'lines'} Claude suggested ${n === 1 ? 'was' : 'were'} left out because your profile doesn't support ${n === 1 ? 'it' : 'them'}.`
export const leftOutTitle = (n: number) => `Left out, and why (${n})`
export const LEFT_OUT_INTRO =
  'Claude suggested these lines, and the check left them out. If one is true, add the fact to your profile in your own words and write the resume again.'
export const LEFT_REASONS = {
  term: (t?: string) =>
    t ? `"${t}" isn't in the facts this line rests on.` : "A name in it isn't in the facts this line rests on.",
  number: (t?: string) =>
    t ? `"${t}" isn't in the facts this line rests on.` : "A figure in it isn't in the facts this line rests on.",
  'posting-word': (t?: string) =>
    t
      ? `"${t}" is the job's word, and none of the facts this line rests on uses it.`
      : "It uses the job's wording, and none of the facts it rests on does.",
  basis: () => "It doesn't rest on facts that belong in this part of the resume.",
  banned: () => 'It uses a word that says nothing your facts show.',
  'too-long': () => 'It was too long for one line.',
  'over-limit': () => 'There were already enough lines in this part.',
  repeat: () => 'It repeated another line.'
} as const
export const ADD_TO_PROFILE = 'Add this to your profile'
export const UNDO = 'Undo'
export const LINE_REMOVED = 'Line removed'
export const LINE_MOVED = 'Line moved'
export const addToProfileLabel = (line: string) => `Add this to your profile: ${line}`
export const CONFIRM_BEFORE_SENDING = 'Confirm before sending'
export const HEADER_UNCONFIRMED = "Your name and contact details aren't confirmed yet."
export const ORPHANS = "Lines that can't be sent"

// LineEditor
/** Read out for a line with the margin mark: it rests on a fact the person has not confirmed. */
export const NOT_CONFIRMED_LINE = "Rests on a fact you haven't confirmed."
export const LINE_RESTS_ON = 'What this line rests on'
export const CONFIRM = 'Confirm'
export const EDIT_THIS_LINE = 'Edit this line'
export const DONE = 'Done'
export const CHANGE_BACK = 'Change it back'
export const NOT_IN_DOWNLOAD = 'Not in the download'
export const EDIT = 'Edit'
export const MOVE_UP = 'Move up'
export const MOVE_DOWN = 'Move down'
export const REMOVE = 'Remove'
/** A line's action for a screen reader: "Move up: Led the…". */
export const actionOn = (action: string, line: string) => `${action}: ${line}`

// DownloadDrawer
export const NOT_STARTED = "The download didn't start. Try again."
export const NO_MAKER = "CareerOS couldn't load what it needs to make this file. Check your connection and try again."
export const TWO_PAGES = 'This runs over two pages. Remove a few lines.'
export const NO_PDF_NAME = "PDF can't show some characters in your name. Download Word instead."
export const NO_PDF_LINE = "PDF can't show some characters in this resume. Download Word instead."
export const confirmCount = (n: number) =>
  `${n} ${n === 1 ? 'line needs' : 'lines need'} confirming before you send this`
export const DOWNLOAD_TITLE = 'Download your resume'
export const DOWNLOAD_WORD = 'Download Word'
export const DOWNLOAD_PDF = 'Download PDF'
export const savedAs = (name: string) => `Saved ${name}`
