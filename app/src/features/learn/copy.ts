import { reasonWords } from '../messages'

// Every user-facing string the Learn page and a learning path's page show (docs/design/2.5/learn.html).

export const LEARN = 'Learn'
export const LEDE = 'What your jobs ask for that you could learn in weeks, your paths, and what you’ve learned so far.'
export const READING = 'Reading your paths…'

// Learn home: paths in progress, and the paths that are done.
export const PATHS = 'Paths in progress'
export const PATHS_DONE = 'Paths you finished'
export const SEARCH_THIS_WEEK = 'Search step this week:'
/** The jobs a path is for: two by name, then how many more. */
export function forJobs(companies: string[]): string {
  const u = [...new Set(companies)]
  if (u.length <= 2) return `For ${u.join(' and ')}`
  return `For ${u[0]}, ${u[1]} and ${u.length - 2} more`
}
export const hoursAWeek = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'} a week`
export const targetOn = (day: string) => `Target ${monthDay(day)}`
export const DONE = 'Done'
export const progressWords = (hoursDone: number, hours: number, stepsDone: number, steps: number, done = true) =>
  `${num(hoursDone)} of ${num(hours)} hours · ${stepsDone} of ${steps} steps${done ? ' done' : ''}`
export const HOURS_DONE = 'Hours done'

// What to learn next (PRD v2.5 8.3, #532): the Skill coach's topics, ranked by code.
export const NEXT = 'What to learn next'
export const SKILL_COACH = 'Skill coach'
export const rankedFrom = (of: number, jobs: number, perWeek: number) =>
  `Ranked from ${of === jobs ? `your ${of} saved ${of === 1 ? 'job' : 'jobs'}` : `the ${of} of your saved jobs with a fit read`}: how many ask for it (a job at Interviewing counts more), how big the gap is, and how long it takes at ${hoursAWeek(perWeek)}.`
export const ASKING = 'Jobs asking'
export const GAP_SIZE = 'Gap'
export const TIME_TO_LEARN = 'Time to learn'
export function jobsAsking(must: number, nice: number, of: number, near?: { company: string; stage: string }): string {
  const ask =
    must && nice
      ? `Must-have in ${must} of ${of}, nice to have in ${nice}`
      : must
        ? `Must-have in ${must} of ${of}`
        : `Nice to have in ${nice} of ${of}`
  return near ? `${ask}, with ${near.company} at ${near.stage}` : ask
}
const reads = (n: number) => `${n} fit ${n === 1 ? 'read' : 'reads'}`
export const gapSize = (fresh: number, partly: number) =>
  fresh && partly
    ? `New to you in ${reads(fresh)}, partly met in ${partly}`
    : fresh
      ? `New to you in ${reads(fresh)}`
      : `Partly met in ${reads(partly)}`
export const timeToLearn = (hours: number, weeks: number, perWeek: number, left: boolean) =>
  `About ${num(hours)} hours${left ? ' left' : ''}: ${weeks} ${weeks === 1 ? 'week' : 'weeks'} at ${perWeek} a week`
export const PATH_IN_PROGRESS = 'Path in progress'
export const LEARNABLE = 'Learnable in weeks'
export const OPEN_PATH = 'Open the path'
export const MAKE_PATH = 'Make a path'
export const makePathFor = (topic: string) => `Make a path for ${topic}`
export const NOT_NOW = 'Not now'
export const notNowFor = (topic: string) => `Not now: ${topic}`
export const WHY_WAITING = 'The why is on its way.'
export const EXPLAINING = 'Putting the top three in plain words…'
export const STOP_EXPLAINING = 'Stop putting these in plain words'
export const NEXT_REASSURE =
  'A gap is about the postings’ wording, not about your worth. Topics only: courses and links come from you, or from Claude chat with a link.'
export const NEXT_BY_CLAUDE = 'Code ranked these from your jobs’ fit reads. Claude wrote the why, then code checked it.'
export const NEXT_BY_CODE = 'Code ranked these from your jobs’ fit reads, and wrote the reasons.'
export const nextNoClaude = (reason: string | undefined) =>
  `${reason ? `Claude isn't available because ${reasonWords(reason)}.` : "Claude couldn't put these in plain words just now."} They're ranked by code, with its reasons.`
export const ALL_PUT_ASIDE = 'You’ve put these aside for now. They come back the next time you open CareerOS.'

// Learn home with no path yet: one next step.
export const EMPTY_TITLE = 'Learning starts from your jobs'
export const EMPTY_BODY =
  'Once a few saved jobs have a fit read, the Skill coach shows what they ask for that you could learn in weeks, and how long each would take.'
export const OPEN_JOBS = 'Open Jobs'
export const NO_PATHS_TITLE = 'No learning paths yet'
export const NO_PATHS_BODY =
  'Ask the Skill coach what your saved jobs ask for that you could learn in weeks. A plan it makes shows here as a path.'
export const ASK_SKILL = 'Ask the Skill coach'

// A path's page.
export const toward = (gap: string, n: number, of: number) =>
  of > 0 && n > 0 ? `Toward “${gap}”, asked for by ${n} of your ${of} saved jobs.` : `Toward “${gap}”.`
export const WHERE = 'Where this path stands'
export const DONE_SO_FAR = 'Done so far'
export const HOURS_A_WEEK = 'Hours a week'
export const CHANGE = 'Change'
export const CHANGE_HOURS = 'Change hours a week'
export const HOURS_HINT = 'From 1 to 60. The target date follows it.'
export const HOURS_BAD = 'Enter a whole number of hours from 1 to 60.'
export const SAVE = 'Save'
export const CANCEL = 'Cancel'
export const TARGET_DATE = 'Target date'
export const hoursLeft = (left: number, perWeek: number) => `${num(left)} hours left at ${perWeek} a week`
export const ALL_DONE = 'Every step is done.'

export const STEPS = 'Steps, week by week'
export const STEPS_SUB = 'Each week keeps one search step. Learning never replaces the search.'
export const weekTitle = (week: number, now: boolean) => `Week ${week}${now ? ', this week' : ''}`
export const weekSub = (from: string, to: string, hours: number) =>
  `${monthDay(from)} to ${monthDay(to)} · ${hoursWords(hours)}`
export const hoursWords = (n: number) => `${num(n)} ${n === 1 ? 'hour' : 'hours'}`
export const SEARCH_STEP = 'Search step'
export const NO_SEARCH = 'You’ve started a job you accepted, so the search steps stop.'
/** The weeks folded away: "Week 1 (done) and week 4". */
export function otherWeeks(weeks: { week: number; done: boolean }[]): string {
  const words = weeks.map((w, i) => `${i ? 'week' : 'Week'} ${w.week}${w.done ? ' (done)' : ''}`)
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export const FOR = 'What it’s for'
export const GAP = 'The gap this path closes'
export const JOBS_ASKING = 'The jobs that ask for it'
export const NO_JOBS = 'No saved job is linked to this path.'

export const RESOURCES = 'Resources'
export const ADD_LINK = 'Add a link'
export const RESOURCES_NOTE =
  'Links you added, or that came from Claude chat with the page’s own words. CareerOS doesn’t rate them.'
export const NO_RESOURCES = 'No links yet. Add one you found useful: a guide, a repo or your own notes.'
export const THE_PAGE_SAYS = 'The page says'
export const NEW_TAB = '(opens a new tab)'
export const addedByYou = (day: string) => `Added by you, ${monthDay(day)}`
export const fromClaude = (day: string) => `From Claude chat, ${monthDay(day)}`
export const LINK = 'Link'
export const LINK_HINT = 'A full address that starts with https://'
export const LINK_BAD = 'Use a full address that starts with https://, such as https://example.com/notes.'
export const LINK_TITLE = 'Title (optional)'
export const SAVE_LINK = 'Add the link'
export const TOO_MANY_LINKS = 'This path holds as many links as it can. Your saved links are below.'

export const moreFor = (goal: string) => `More for ${goal}`
export const REMOVE_PATH = 'Remove this path'
export const pathRemoved = (goal: string) => `Removed the path ${goal}.`
export const UNDO = 'Undo'
export const PATH_GONE = 'This path isn’t here'
export const PATH_GONE_BODY = 'It may have been removed. Your other paths are in Learn.'

// The learning log (PRD v2.5 8.2, #531), and a finished outcome offered as a fact.
export const ADD_TO_LOG = 'Add to the log'
export const LOG = 'Your learning log'
export const logSince = (hours: number, since: string) =>
  `What you learned or built: ${hoursWords(hours)} since ${monthDay(since)}.`
export const LOG_EMPTY =
  'Learned or built something already? Add it to the log. A finished project or a passed exam can become a fact on your profile, once you confirm it.'
export const DATE = 'Date'
export const HOURS = 'Hours'
export const WHAT = 'What you learned or built'
export const LOG_LINK = 'Link (optional)'
export const LOG_LINK_HINT = 'A repo, a write-up or a certificate. It starts with https://'
export const PATH = 'Path'
export const NO_PATH = 'None'
export const OFFER = 'It’s a finished outcome: offer it as a fact for my profile'
export const OFFER_HINT =
  'A finished project, a passed exam or a certificate. You confirm the words next; until then it’s never used in a resume or a claim.'
export const SAVE_TO_LOG = 'Save to the log'
export const NOT_SAVED = 'Not saved yet: fix what’s marked. Everything else is kept.'
export const LOG_PROBLEMS = {
  date: 'Enter the day, no later than today.',
  hours: 'Enter the hours, from 0.5 to 24, in halves such as 2.5.',
  what: 'Say what you learned or built, in up to 300 characters.',
  link: 'A link needs to start with https://'
} as const
export const ADDED = 'Added to your log.'
export const ADDED_OFFERED = 'Added to your log. The fact waits for your OK there.'
export const OFFERED = 'Offered as a fact, needs your OK'
export const NEEDS_OK = 'Needs your OK'
export const OFFERED_HEAD = 'Offered as a fact for your profile'
export const UNTIL_CONFIRMED = 'Until you confirm it, it’s never used in a resume or a claim.'
export const CONFIRM_FACT = 'Confirm the fact'
export const EDIT_WORDS = 'Edit the words'
export const KEEP_IN_LOG = 'Keep it in the log only'
export const THE_WORDS = 'The fact, in your words'
export const SAVE_WORDS = 'Save the words'
export const WORDS_BAD = 'Write the fact in up to 300 characters.'
export const CONFIRMED = 'Confirmed'
export const ON_PROFILE = 'On your profile'
export const FACT_CONFIRMED = 'Confirmed. It’s on your profile now.'
export const KEPT_IN_LOG = 'Kept in the log only. It isn’t offered as a fact.'

/** A day 'YYYY-MM-DD' as "Dec 24". */
export function monthDay(day: string): string {
  const t = Date.parse(`${day}T00:00:00Z`)
  return Number.isNaN(t)
    ? day
    : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
/** Hours in halves, as "2.5". */
const num = (n: number) => String(Math.round(n * 2) / 2)
/** A search step as a sentence: the chat's words start in lower case, after "Meanwhile:". */
export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
