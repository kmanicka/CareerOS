// Every user-facing string the Coaches page shows.

export const COACHES = 'Coaches'
export const COACHES_LEDE =
  'Each coach helps with one part of your search. Turn a coach off to stop it being offered. Schedule one to get a briefing from it.'
export const READING_COACHES = 'Reading your coaches…'
export const COACHES_FAILED =
  "Couldn't read your coaches just now. Nothing was lost, and the built-in coaches still answer in conversations."
export const BUILT_IN_HEADING = 'Built-in coaches'
export const YOUR_COACHES = 'Your coaches'
export const ownCount = (n: number, max: number) => `${n} of ${max}`
export const NEW_COACH = 'New coach'
export const OWN_FULL = (max: number) => `You have ${max} coaches of your own, the most CareerOS keeps.`
export const NO_OWN = 'No coaches of your own yet'
export const NO_OWN_BODY =
  'Make a coach for one part of your search, such as system design practice or levels and pay. Start from a template or a blank page.'
export const ALWAYS_ON = 'Always on'
export const CAREER_STAYS_ON = 'Leads when no other coach fits, so it stays on'
export const OFF_NOTE = 'Off: not offered in conversations'
export const NOT_SCHEDULED = 'Not scheduled'
export const SCHEDULED = 'Scheduled'
export const NO_BRIEFINGS_YET = 'No briefings yet'
export const lastBriefing = (date: string) => `Last briefing ${date}`
export const turnedOff = (name: string) => `${name} is off. It won't be offered in conversations.`
export const UNDO = 'Undo'

// ───────── a coach's page
export const ALL_COACHES = 'All coaches'
export const START_CONVERSATION = 'Start a conversation'
export const EDIT = 'Edit'
export const TURN_ON_TO_TALK = 'Turn this coach on to start a conversation with it.'
export const STATUS = 'Status'
export const SCHEDULE = 'Schedule'
export const TOOLS = 'Tools'
export const READS = 'Reads'
export const NOTHING = 'Nothing'
export const BRIEFINGS = 'Briefings'
export const NO_BRIEFINGS = 'No briefings yet. A coach leaves one when it runs on a schedule.'
export const SET_SCHEDULE = 'Set a schedule'
export const CONVERSATIONS = 'Conversations'
export const NO_CONVERSATIONS = 'No conversations with this coach yet.'
export const lastMessage = (date: string) => `Last message ${date}`
export const COACH_GONE = 'This coach is no longer here'
export const COACH_GONE_BODY = 'It may have been removed in another window.'
/** Until the editor is built (#521). */
export const editCoach = (name: string) => `Edit ${name}`
export const EDITOR_SOON = 'Editing and making coaches comes in a later phase.'

/** A schedule in words (PRD v2.5 6.1): "Mondays 9:00", or "Every day 9:00". */
export const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'] as const
export const DAILY = 'Every day'
/** The tool groups (PRD v2.5 5.1) and what a coach may read, as the page lists them. */
export const GROUP_WORDS = {
  profile: 'profile',
  jobs: 'jobs',
  fit: 'fit reads',
  resume: 'resume',
  interview: 'interview prep',
  network: 'network',
  learn: 'learning',
  offers: 'offers',
  plans: 'plans',
  drafts: 'drafts',
  browser: 'web pages'
} as const
export const READ_WORDS = {
  profile: 'profile',
  jobs: 'jobs',
  network: 'network',
  learning: 'learning',
  offers: 'offers'
} as const

// ───────── the built-in coaches' default records (builtIn.ts): name, what it's for, hello, starters, and what it leads
export const CAREER = 'Career coach'
export const SKILL = 'Skill coach'
export const INTERVIEW = 'Interview coach'
export const NETWORKING = 'Networking coach'
export const OFFER = 'Offer coach'
export const CAREER_SCOPE = 'Jobs, networking, resume, the first week'
export const SKILL_SCOPE = 'Skills, gaps across jobs, learning plans'
/** Starter prompts in an empty conversation with each coach (#352): sent as the person's own words. */
export const SKILL_STARTERS = [
  'What should I learn first for my saved jobs?',
  'Make me a learning plan',
  'Which of my skills transfer?'
]
export const INTERVIEW_STARTERS = [
  'Build me a story about a conflict',
  'Give me a mock interview for a saved job',
  'What will they ask in the system design round?'
]
export const NETWORKING_STARTERS = [
  'Make me an outreach plan',
  'Who should I ask about my saved jobs?',
  'Draft an informational interview request'
]
export const OFFER_STARTERS = [
  'What should I ask about my offer?',
  'Help me word a counter',
  'I’d like to accept my offer as it is'
]
export const INTERVIEW_SCOPE = 'Stories, mock interviews, prep for one job'
export const NETWORKING_SCOPE = 'Outreach plans, contacts, drafts'
export const OFFER_SCOPE = 'Your offers, questions to ask, a counter'
export const INTERVIEW_LEADS = [
  'Leads: stories from your facts, mock interviews and prep for one job.',
  'Hands back to the Career coach for the resume, fit reads and offers.'
]
export const NETWORKING_LEADS = [
  'Leads: an outreach plan for your saved jobs, one step at a time, your contacts and the drafts to them.',
  'Never sets a quota, and never finds people for you: only contacts you add.'
]
export const OFFER_LEADS = [
  'Leads: your offers side by side, what to ask the employer, and how to word a counter or say yes.',
  'Uses only your own figures and the job posting’s. It has no market pay data, and accepting as it is is always a choice.',
  'It’s for your new offers, not for reviewing a severance deal.'
]
export const CAREER_LEADS = [
  'Leads: the first week, jobs and fit, networking, follow-ups, resume and LinkedIn, screen prep and stories, and your first 90 days in a new job.',
  'Also: skills, gaps across your jobs and learning plans.'
]
export const SKILL_LEADS = [
  'Leads: skills, gaps across jobs and learning plans.',
  'Never recommends a course or link it has no source for, and keeps a search step in every week.'
]
export const CAREER_HELLO = "I'm the Career coach. I help with jobs, your resume and the people who can help."
export const SKILL_HELLO = "I'm the Skill coach. I help with your skills, the gaps across your jobs and learning plans."
export const INTERVIEW_HELLO =
  "I'm the Interview coach. I help you build stories from your facts, practise answers and get ready for one job's interview."
export const NETWORKING_HELLO =
  "I'm the Networking coach. I help you reach people at the jobs you saved, one step at a time."
export const OFFER_HELLO =
  "I'm the Offer coach. I help you read an offer, ask the right questions, and word a counter if you want one. Saying yes as it is is fine too."
