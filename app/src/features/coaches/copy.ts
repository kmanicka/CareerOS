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
/** A schedule picked in the editor that Claude hasn't set up: CareerOS makes its briefing when opened (PRD v2.5 9.5). */
export const RUNS_ON_OPEN = 'Runs when you open CareerOS'
export const onOpen = (when: string) => `${when}, when you open CareerOS`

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

// ───────── the editor (#521, PRD v2.5 6.2 and 9.1; docs/design/2.5/coach-editor.html)
export const NEW_COACH_LEDE =
  'Start from a template for a US tech search, or a blank one. You can change everything after.'
export const START_FROM = 'Start from'
export const ownUsed = (n: number, max: number) => `You have ${n} of ${max} coaches of your own.`
export const OWN_FULL_HOW = (max: number) =>
  `You have ${max} coaches of your own, the most CareerOS keeps. To add another, delete one you no longer use, from its Edit page.`
export const startFrom = (name: string) => `Start from ${name}`
export const START_BLANK = 'Start blank'
export const START_TEMPLATE = 'Start from a template'
export const CANCEL = 'Cancel'
export const fromTemplate = (name: string) => `From the ${name} template.`
export const savedOn = (date: string) => `Saved ${date}.`
export const BUILT_IN_TAG = 'Built-in'
export const BUILT_IN_LEDE = 'Changes here change how it coaches you. Its schedule, briefings and conversations stay.'
export const RESET = 'Reset to default'
export const resetAsk = (name: string) =>
  `Reset the ${name} to how CareerOS ships it? Its name, what it's for, voice, charter, tools and what it reads go back to the default, and your changes to them are gone. Its schedule, briefings and conversations stay.`
export const KEEP_CHANGES = 'Keep my changes'
export const RESET_DONE = 'Reset to default.'
export const SAVE = 'Save coach'
export const DELETE = 'Delete coach'
export const deleteAsk = (name: string, scheduled: boolean) =>
  `Delete ${name}? Its conversations stay, and the Career coach answers them.${scheduled ? ' Its schedule keeps running until you ask Claude to stop it.' : ''}`
export const KEEP_COACH = 'Keep it'
export const SAVED = 'Coach saved.'

export const ABOUT = 'About this coach'
export const NAME = 'Name'
export const NAME_HINT = '2 to 40 characters.'
export const PURPOSE = "What it's for"
export const PURPOSE_HINT = 'One line. It shows on the Coaches list and is sent to Claude.'
export const VOICE = 'Voice'
export const PRESET = 'Preset'
export const PRESETS = { warm: 'Warm', direct: 'Direct', peer: 'Peer', senior: 'Senior leader' } as const
export const PRESET_HINTS = {
  warm: 'Warm: kind and encouraging, and still plain about what to do next.',
  direct: 'Direct: short and plain. Says what to do first.',
  peer: 'Peer: like a colleague a level up. Casual, and straight about trade-offs.',
  senior: 'Senior leader: like a hiring manager. Asks why, and what came of it.'
} as const
export const OWN_WORDS = 'In your own words (optional)'
export const OWN_WORDS_EG = 'For example: no pep talks, just the next thing to fix.'
export const CHARTER = 'Charter'
export const CHARTER_HINT = 'What this coach cares about and how it works, in your words. Up to 1,500 characters.'
export const CHARTER_BUILT_IN =
  'Empty, it coaches as CareerOS ships it. What you write here is added to that, in your words.'
export const CHARTER_CANT =
  "A charter can't turn off the checks. Every sentence about you is still checked against your facts, drafts still wait for facts you've confirmed, the wellbeing check still runs, and the coach can use only the tools you tick below. Those are code, not words."
export const TOOLS_TITLE = 'Tools it may use'
export const TOOLS_HINT = 'A tool can look things up or suggest a card. Nothing is saved until you accept the card.'
export const READS_TITLE = 'What it may read'
export const READS_HINT = 'What this coach sees of your CareerOS data, here and when it runs on a schedule.'
export const NEVER_READ =
  'Never read, by any coach: your deal-breaker and must-have answers, your notice period, private notes on contacts, and the reason for a career break.'
/** Each tool group's name and line (PRD v2.5 5.1). */
export const GROUP_LINES = {
  profile: ['Profile', 'Your facts, and suggesting new ones'],
  jobs: ['Jobs', 'Your saved jobs and their stages'],
  fit: ['Fit', 'Reading a job against your facts'],
  resume: ['Resume', 'Tailoring a resume for one job'],
  interview: ['Interview', 'Stories, mock interviews, prep for a job'],
  network: ['Network', 'Contacts, interactions, outreach plans'],
  learn: ['Learn', 'Learning paths and the learning log'],
  offers: ['Offers', 'Your offers and questions to ask'],
  plans: ['Plans', 'Weekly and first-week plans'],
  drafts: ['Drafts', 'Notes and messages, from templates'],
  browser: ['Browser', 'Reading a page you point it to']
} as const
export const READ_LINES = {
  profile: ['Profile', 'Facts, roles, skills, credentials'],
  jobs: ['Jobs', 'Saved jobs, stages, fit reads'],
  network: ['Network', 'Contacts, interactions, events'],
  learning: ['Learning', 'Learning paths and the log'],
  offers: ['Offers', 'Offers and what you asked']
} as const
export const templateMeta = (tools: string, reads: string) =>
  tools ? `Tools: ${tools}. Reads: ${reads || 'nothing'}.` : 'No tools picked yet.'

/** What stops a save: the line under the field, and the summary's short form. */
export const fixCount = (n: number) => `Fix ${n === 1 ? '1 thing' : `${n} things`} before saving:`
export const PROBLEM = {
  nameLength: ['Give it a name of 2 to 40 characters.', '2 to 40 characters'],
  nameTaken: ['You already have a coach called that. Pick another name.', 'you already have a coach called that'],
  purposeEmpty: ["Say what it's for, in one line.", 'empty'],
  purposeLong: ['Keep it to one line, up to 120 characters.', 'over one line or 120 characters'],
  wordsLong: ['Keep your own words to 300 characters.', 'over 300 characters'],
  charterLong: ['Keep the charter to 1,500 characters.', 'over 1,500 characters'],
  toolsNone: ['Pick at least one tool group.', 'none picked']
} as const

// Schedule (PRD v2.5 9.1)
export const SCHEDULE_INTRO =
  "A scheduled coach leaves you a briefing: what changed, what's due, and up to five next steps. It never acts for you."
export const HOW_OFTEN = 'How often'
export const HOW = { off: 'Off', daily: 'Daily', weekly: 'Weekly' } as const
export const DAY = 'Day'
export const TIME = 'Time'
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const TIMES = ['07:00', '08:00', '09:00', '12:00', '17:00', '19:00']
export const REQUEST = 'Request to give Claude'
export const scheduleRequest = (coach: string, when: string) => `Schedule my CareerOS ${coach} ${when}`
export const stopRequest = (coach: string) => `Stop my CareerOS ${coach} schedule`
export const askLead = (coach: string, when: string) =>
  `CareerOS can't set up a schedule by itself. To run the ${coach} ${when}, ask Claude in a chat:`
export const STOP_LEAD = 'To stop it, ask Claude in a chat:'
export const SAVE_FIRST = 'Save this coach, so Claude can find it.'
export const ASK_STEPS = [
  'Copy the request.',
  'Paste it into a chat in the Claude desktop app, signed in to this same account. Runs happen while that app is open, and use your Claude usage.',
  'Come back here. This shows Scheduled once Claude has set it up.'
]
export const STOP_STEPS = [
  'Copy the request and paste it into a chat with Claude.',
  'This shows Not scheduled once Claude has removed it. Until then, it may still run.'
]
export const COPY = 'Copy'
export const COPIED = 'Copied'
export const WAITING = 'Copied. Waiting for Claude to set it up…'
export const NOT_COPIED = "Couldn't copy. Select the request and copy it yourself."
export const KEEP_OFF = 'Keep it off'
export const STOP_SCHEDULE = 'Stop schedule'
export const KEEP_SCHEDULE = 'Keep the schedule'
export const nextOn = (date: string) => `Next: ${date}`
/** The editor's fallback state (#539, design coach-editor frame 11). */
export const firstOpenAfter = (time: string, day: string | null) =>
  `Until Claude sets it up, this coach writes its briefing the first time you open CareerOS after ${time} ${day ? `on ${day}` : 'each day'}.`
export const CHANGE_SCHEDULE = 'To change the day or time, stop this schedule, then set a new one.'

/** The templates' words (PRD v2.5 6.2). Their figures and facts come only from the person and the posting. */
export const TEMPLATE_TEXT = {
  systemDesign: {
    name: 'System design prep',
    purpose:
      'Practices system design questions at your target level. Asks for requirements, scale and trade-offs first.',
    charter:
      "Help me practice system design interviews at my target level. Start every question by asking me for the requirements: who uses it, how many, read or write heavy, and what can fail. Make me state scale numbers before I draw anything. Push on trade-offs: consistency against latency, cost against simplicity, build against buy. When I skip a step, say which one and let me try again. Where you can, use the kinds of systems in my saved jobs. After each practice, name two things that went well and one to work on, and offer to log the practice in Learn. One question per session. Never tell me I'd pass or fail a real interview."
  },
  coding: {
    name: 'Coding interview prep',
    purpose: "Plans practice by topic and logs it in Learn. Never says you solved something you didn't log.",
    charter:
      "Help me plan coding interview practice by topic: arrays and strings, hash maps, trees and graphs, dynamic programming, and the topics my saved jobs mention. Suggest one topic and a few problems at a time, easiest first. Ask me to explain my approach and its time and space cost before I code. When I say I practiced, offer to log it in Learn. Count only what I log: never say I solved something I didn't log, and never guess how ready I am. Keep a search step in every week, so practice doesn't replace applying."
  },
  comp: {
    name: 'Comp and levels',
    purpose: 'Explains levels, total compensation and what to ask. Figures only from you and the posting.',
    charter:
      "Explain levels and total compensation in plain words: base, bonus, RSU grants and how they vest, refreshers and sign-on. Help me read an offer or a posting's pay range, and list what to ask the recruiter. Use figures only from me and the posting; never guess market pay or what a company will pay. When a figure is missing, say so and suggest how to ask for it. Accepting an offer as it is is always a fine choice."
  },
  recruiter: {
    name: 'Recruiter screen',
    purpose:
      'Practices the recruiter call: your pitch, why this company, timeline, and pay without naming a number first.',
    charter:
      'Help me practice the recruiter call: my short pitch, why this company, my timeline, and my work authorization, said the way I choose. Help me answer pay questions without naming a number first. Ask one question at a time, as a recruiter would, then give one thing that worked and one to change. Use only my facts and the posting, and never state a visa rule.'
  },
  blank: {
    name: 'Blank',
    purpose: 'Start from nothing. You write the charter and pick the tools.',
    charter: ''
  }
} as const

// ───────── briefings (#538, PRD v2.5 9.3, 9.4)
export const BRIEFINGS_PAUSED = 'Briefings paused while you take a break'
export const lastOn = (when: string) => `Last briefing: ${when}`
export const NEW = 'New'
export const DIDNT_RUN = 'Didn’t run. It didn’t leave a reason.'
export const IN_A_ROW =
  'Its last three runs left no briefing. Check the task in Claude’s scheduled tasks, or stop the schedule.'
/** A briefing's row: what it held, in counts. */
export function briefingSummary(next: number, due: number, found: number): string {
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`
  const parts = [next && n(next, 'next step'), due && `${n(due, 'thing')} due`, found && `${found} found`].filter(
    (p): p is string => !!p
  )
  return parts.length ? parts.join(', ') : 'Nothing new'
}
