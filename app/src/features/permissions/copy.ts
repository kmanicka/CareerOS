// Every user-facing string the "What CareerOS can do" screen shows.

export const TITLE = 'What CareerOS can do'
export const INTRO =
  'When CareerOS opens in Claude, it asks for these permissions. Each one is used only for the features listed with it. You can say no to any of them.'
export const USED_FOR = 'What uses it'
export const IF_NO = 'If you say no'
export const askedAs = (name: string) => `Asked for as: ${name}`
export const NOTHING_ELSE =
  'CareerOS asks for nothing else. It has no server of its own, sends no telemetry, and the people who made it receive none of your data.'
export const SEE_SAMPLE = 'See a sample first'

export interface Permission {
  /** The key in runtime/capabilities.json, as the artifact declares it. */
  key: string
  name: string
  usedFor: string
  ifNo: string
}

/** One entry for each capability in runtime/capabilities.json, in the same order (a test keeps them equal). */
export const PERMISSIONS: Permission[] = [
  {
    key: 'sample',
    name: 'Claude',
    usedFor:
      'Reading your resume, a job posting, a link or your LinkedIn profile into facts you check; the fit read for a job; writing tailored resume lines and LinkedIn edits. Only the text for that task is sent, when you ask for it.',
    ifNo: 'Claude reads and writes nothing. You can still add facts and jobs by hand and see the sample, but there is no fit read and no tailored resume.'
  },
  {
    key: 'db',
    name: 'Storage',
    usedFor:
      'Keeping your profile, jobs, fit reads, resumes, notes and answers in your own Claude account, so they are there next time.',
    ifNo: "CareerOS can't open, because it has nowhere to keep your data."
  },
  {
    key: 'user',
    name: 'Your account id',
    usedFor: 'Keeping your data under your own account, apart from anyone else. CareerOS uses only the id.',
    ifNo: "CareerOS can't open, because it can't tell which data is yours."
  },
  {
    key: 'desktop',
    name: 'Install as an app',
    usedFor:
      '"Install as an app" in Settings, which opens CareerOS in its own window of the Claude desktop app. In that window only, a desktop notification when a coach\'s briefing arrives, if you turn on "Tell me when a briefing arrives" in Settings. It is off until you do, and it never shows what the briefing says.',
    ifNo: 'CareerOS stays a page in Claude, with no notifications. Everything else works the same.'
  },
  {
    key: 'downloads',
    name: 'Downloads',
    usedFor: 'Saving a resume as a Word or PDF file, and saving a backup file, to your device.',
    ifNo: "Files don't save. Your resumes and data stay in CareerOS, where you can still read them."
  },
  {
    key: 'mcp',
    name: "Claude's browser",
    usedFor:
      'Opening a job link or a page you add and reading its text, and reading your own LinkedIn profile when you ask. It only opens and reads pages; it never writes to a site. It works in a chat in the Claude desktop app.',
    ifNo: 'Paste the page text instead. Everything else works the same.'
  }
]
