// Every user-facing string the today screen shows.

export const TODAY = 'Today'
export const LEDE = 'What is waiting for you, from your jobs, your plans and your facts. Take it one thing at a time.'
// The sections, in the order they are shown.
export const DUE = 'Coming up'
export const DRAFT_FOLLOW_UP = 'Draft the follow-up'
export const draftFollowUpFor = (title: string) => `Draft the follow-up for ${title}`
export const QUESTIONS = 'Only you can answer these'
export const QUESTIONS_HINT = 'Only you can answer these. Each answer carries over to other jobs that ask the same.'
export const ANSWER = 'Answer'
export const answerFor = (title: string) => `Answer the questions for ${title}`
export const PLANS = "This week's plan"
/** The same section's heading when it holds a First 90 days plan, which runs for months, not a week (#361). */
export const PLANS_ONGOING = 'Your plans'
export const inConversation = (title: string) => `From the conversation ${title}`
/** A plan kept from a conversation the person deleted (PRD 6.7). */
export const fromDeleted = (title: string) => `From the conversation ${title}, which you deleted`
export const OPEN_CONVERSATION = 'Open the conversation'
/** A learning path on Today (#530): this week's steps, and the way to the whole path in Learn. */
export const PATH_KIND = 'Learning path'
export const pathWeek = (week: number) => `Week ${week} of the path, in Learn`
export const OPEN_PATH = 'Open the path'
export const openPath = (goal: string) => `Open the path ${goal}`
export const openConversation = (plan: string) => `Open the conversation with ${plan}`
export const FACTS = 'Facts to look at when you can'
export const factsWaiting = (n: number) =>
  n === 1 ? '1 fact is waiting for you to confirm it.' : `${n} facts are waiting for you to confirm them.`
export const OPEN_PROFILE = 'Open Profile'
export const NEXT_STEPS = 'Your jobs'
export const JOBS_LIST = 'Your jobs, with their verdict and one next step'
export const NOT_READ = 'Not read yet'
// Done so far (PRD 12.2, design decision 8): local counts, shown only above zero, no streaks, and they can be hidden.
export const DONE_SO_FAR = 'Done so far'
export const DONE_HINT = 'Counted here only. Nothing leaves your account.'
export const HIDE_DONE = 'Hide this'
export const SHOW_DONE = 'Show what you’ve done'
export const doneCount = {
  confirmed: (n: number) => (n === 1 ? '1 fact confirmed' : `${n} facts confirmed`),
  read: (n: number) => (n === 1 ? '1 job read' : `${n} jobs read`),
  copied: (n: number) => (n === 1 ? '1 draft copied' : `${n} drafts copied`),
  steps: (n: number) => (n === 1 ? '1 plan step done' : `${n} plan steps done`),
  applied: (n: number) => (n === 1 ? 'Applied to 1 job' : `Applied to ${n} jobs`),
  replied: (n: number) => (n === 1 ? '1 reply' : `${n} replies`),
  screens: (n: number) => (n === 1 ? '1 screen booked' : `${n} screens booked`)
}
export const RUNWAY = 'Runway (optional)'
export const RUNWAY_HINT = 'The month your money plan runs to, as YYYY-MM. It is only shown back to you.'
export const runwayTo = (m: string) => `You planned for this search to run to ${m}.`
export const SAVE_RUNWAY = 'Save'
export const RUNWAY_BAD = 'Write the month as YYYY-MM.'
export const copiedFollowUp = (company: string) =>
  `Follow up on the note you sent about ${company}, if you haven't heard back`
/** Once a job is Accepted (#361): why the search steps are gone, and how to bring them back. */
export const STARTED =
  'You’ve accepted a job, so Today no longer suggests search steps. To see them again, change that job’s status on Jobs.'
/** The quiet bridge from the search to the new job (#361): no counts, no dates. */
export const BEFORE_YOU_START =
  'Before you start: once it’s safe, tell the other employers your decision, and keep in touch with the people who helped you.'
export const NOTHING_NEEDED = 'Nothing needs you right now.'
export const NO_JOBS = "Add a job you're aiming for"
export const ADD_A_JOB = 'Add a job'
export const NO_JOBS_HINT = 'Paste a link or the text of a posting, and CareerOS reads what it asks for.'
// The backup reminder (#290): every 30 days, quiet, with no count of days.
export const BACKUP = 'Back up your data'
export const BACKUP_HINT = "It's a good idea to keep a copy of your data on your device."
export const GO_TO_YOUR_DATA = 'Go to Your data'
export const NOT_NOW = 'Not now'
