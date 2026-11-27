import type { ReqTier, Target } from '../../model/types'

// Every user-facing string the jobs screen shows. The status names are in targetLogic.ts: they are stored values too.

export const DUPLICATE = 'You already have this job'
export const TIER_HEADINGS: Record<Target['tier'], string> = {
  1: '1 · Apply this week',
  2: '2 · Next 2 weeks',
  3: '3 · Opportunistic',
  4: '4 · Deprioritize'
}
export const PASTED_POSTING = 'Pasted posting'
/** The next step a new job starts with. */
export const FIRST_STEP = 'Read the fit'

// TargetsScreen
export const JOBS = 'Jobs'
export const ADD_JOB = 'Add job'
export const INTRO =
  'Add the jobs you are aiming for, by link or by pasting the posting. Claude reads what each posting asks for. You decide how much time each job gets, and what to do next.'
export const ADD_A_JOB = 'Add a job'
export const CLOSE = 'Close'
export const NO_JOBS = 'No jobs yet'
export const NO_JOBS_HINT =
  'Add a link or paste a posting above. Each job gets a tier, a reason, one next step and a status.'

// AddTarget
export const JOB_LINK = 'Add a job link'
export const JOB_LINK_HINT = "Claude reads the posting in the Claude app's browser. Nothing is written to any site."
export const READ_JOB_LINK = 'Read job link'
export const PASTE_POSTING = 'Paste the job posting'
export const PASTE_POSTING_HINT = "If a posting can't be opened, copy its text and paste it here."
export const READ_PASTED = 'Read pasted posting'
export const BY_HAND = 'Add this job by hand'
export const BY_HAND_HINT =
  'You can still add this job. Tell us the company and the role. The requirements stay empty until Claude can read it.'
export const COMPANY = 'Company'
export const ROLE = 'Role'
export const SAVE_JOB = 'Save this job'
export const CANCEL = 'Cancel'

// TargetRow
export const TIER_LABEL: Record<ReqTier, string> = {
  gate: 'Must have',
  core: 'Core',
  listed: 'Listed',
  boilerplate: 'Boilerplate'
}
export const editJob = (title: string) => `Edit ${title}`
export const nextStep = (step: string) => `Next step: ${step}`
export const POSTED_LONG_AGO = 'Posted over 3 weeks ago'
export const TIER = 'Tier'
export const STATUS = 'Status'
export const REASON = 'Reason'
export const NEXT_STEP = 'Next step'
export const CONTACT = 'Contact'
export const CONTACT_HINT = 'Someone you know there, or the recruiter.'
export const posted = (on: string) => `Posted ${on}`
export const KNOCKOUTS = 'Questions the application may ask'
export const REQUIREMENTS = 'What the posting asks for'
export const REMOVE_ASK = 'Remove this job? Its fit read and resume go too.'
export const YES_REMOVE = 'Yes, remove'
export const yesRemove = (title: string) => `Yes, remove ${title}`
export const KEEP = 'Keep it'
export const keep = (title: string) => `Keep ${title}`
export const OPEN_POSTING = 'Open the posting'
export const openPosting = (title: string) => `Open the posting for ${title}`
export const REMOVE = 'Remove'
export const removeJob = (title: string) => `Remove ${title}`
