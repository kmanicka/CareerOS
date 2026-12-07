import type { Interviewer, ReplyId, Searching } from '../../model/types'
import type { ChatRule } from '../../honesty/claims'
import type { EditProblem } from '../../honesty/targetClaim'
import { SEARCHING_WORDS, SHOW_CHECKS as CHECKS_NAME, SUPPORT_TITLE, supportLines } from '../messages'
import { COACH_WORDS, KEPT, authorisedWord, workQuestion } from '../messages'

// Every word the conversation screen shows. The coaches' words are fixed here too: until the coach runtime lands,
// code builds every coach message from these templates and the person's records (docs/specs/chat.md).

// ───────── coaches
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
// ───────── interview stories (#354, docs/specs/interviews.md)
export const STORY_KIND = 'Story'
export const STORY_PARTS = { situation: 'Situation', task: 'Task', action: 'Action', result: 'Result' } as const
export const STORY_BLANK_TASK = 'What was asked of you, in your own words'
export const STORY_BLANK_RESULT = 'How it turned out, and what it meant, in your own words'
export const STORY_NOTE =
  'Built by CareerOS from your confirmed facts. The blanks are yours to fill: CareerOS never fills them for you.'
export const SAVE_STORY = 'Save story'
/** A blank the person filled: their own words, not checked against their facts. */
export const YOUR_WORDS = 'your words'
export const STORY_SAVED = 'Story saved.'
export const STORY_CHANGED = 'A fact this story rests on changed. Build it again to use the facts as they are now.'
export const storyPartFails = (part: string) =>
  `The ${part} says something your facts don’t: a figure, a name or a role word they don’t have. Keep to what the fact says, or write it as your own words in place of a blank.`
export const STORY_REMOVED = 'Story removed.'
export const editStory = (title: string) => `Edit the story ${title}`
export const removeStory = (title: string) => `Remove the story ${title}`
export const STORY_INTRO =
  'Here is a story from your confirmed facts. The blanks are yours: say them in your own words when you practise.'
export const NO_STORY_FACT =
  'None of your confirmed facts matches this yet. Confirm one that does on Profile, or ask for a story about something you did.'
// ───────── mock interviews (#355, docs/specs/interviews.md)
export const MOCK_KIND = 'Mock interview'
/**
 * A question from one of the job's requirements, in the posting's words (the 2.1 panel): years, experience and
 * credentials are walked through; anything else asks for a time, with what was the person's own part.
 */
export const mockQuestion = (requirement: string) => {
  const r = requirement.replace(/[.]+$/, '')
  return /\b(?:years?|experience|degree|certif\w*|licen[cs]e\w*|qualif\w*)\b/i.test(r)
    ? `Walk me through your experience with this: ${r}. What was your own part?`
    : `Tell me about a time your work showed this: ${r}. What did you do yourself, and how did it turn out?`
}
/**
 * A question from one of the person's confirmed achievements that fits a requirement (#473): walked through in the
 * achievement's own words, with what was theirs and what went wrong.
 */
export const mockWalkThrough = (achievement: string) =>
  `Walk me through this: “${achievement.trim().replace(/[.;:]+$/, '')}”. What did you do yourself, and what went wrong?`
/**
 * Each interviewer's fixed follow-ups (#473), taken in turn after each job question: first what was the person's own,
 * then what they would do differently.
 */
export const MOCK_FOLLOW_UPS = {
  'startup-cto': ['Then: which part did you build and ship yourself?', 'Then: what would you do differently now?'],
  'enterprise-director': [
    'Then: who was on your team, and how did you measure the result?',
    'Then: what would you do differently now?'
  ],
  'gcc-engineering-head': [
    'Then: what was your part, not the team’s, and which decision was yours?',
    'Then: what would you do differently now?'
  ],
  'nhs-ward-manager': [
    'Then: how did you keep patients and staff safe while you did it?',
    'Then: what would you do differently now?'
  ],
  'retail-regional-manager': [
    'Then: how did your team on the floor take it, and what was your part?',
    'Then: what would you do differently now?'
  ]
} as const satisfies Record<Interviewer, readonly [string, string]>
/** The questions a mock asks when it has no job, or the job gives none. */
export const MOCK_GENERAL_QUESTIONS = [
  'Tell me about yourself.',
  'Tell me about a time you solved a hard problem at work.',
  'Tell me about a time you disagreed with someone, and what you did.',
  'Tell me about something you are proud of, and your part in it.',
  'Why do you want this kind of role?'
]
/** The interviewers by role name only, never a persona's name (PRD decision 2). */
export const INTERVIEWER_ROLES = {
  'startup-cto': 'Startup CTO',
  'enterprise-director': 'Enterprise operations director',
  'gcc-engineering-head': 'Engineering head at a global capability centre',
  'nhs-ward-manager': 'NHS ward manager',
  'retail-regional-manager': 'Retail regional manager'
} as const
export const mockTitle = (role: string, job?: string) => (job ? `${role}, for ${job}` : role)
export const MOCK_INTRO =
  'Answer each question in your own words, as you would out loud. After each answer you get up to three points to work on. Nothing is scored.'
export const YOUR_ANSWER = 'Your answer'
export const SEND_ANSWER = 'Send answer'
export const MOCK_FEEDBACK = 'Points to work on'
export const MOCK_WAITING = 'Reading your answer…'
export const MOCK_DONE = 'Done. You can practise again any time.'
export const MOCK_STOPPED = 'Stopped. Your answers so far are kept.'
export const STOP_MOCK = 'Stop the mock interview'
export const questionOf = (i: number, n: number) => `Question ${i} of ${n}`
/** The fixed general points when Claude can't read the answer (#355). */
export const MOCK_FIXED = [
  'What was strongest in that answer? Keep it.',
  'Did you say what you did yourself, and give a figure for how it turned out?',
  'Could you say it in under two minutes, and did it answer the question they asked?'
]
export const MOCK_FIXED_NOTE = 'Claude couldn’t read this answer, so these are CareerOS’s general points.'
export const PICK_INTERVIEWER = 'Who should interview you?'
// ───────── prep for one job's interview (#356)
export const PREP_INTERVIEW_KIND = 'Interview prep'
export const prepInterviewTitle = (role: string, company: string) => `Interview: ${role} at ${company}`
export const PREP_AREAS = 'What they’ll likely ask about'
export const PREP_AREAS_NOTE =
  'From the job’s requirements, in the posting’s words. Your stories that fit each are matched by CareerOS.'
/** Before practising (the 2.1 panel): the best prep is someone who has sat that interview. */
export const ASK_HOW_THEY_INTERVIEW = 'If you know someone who works there, ask them how their interviews run.'
/** Asked directly in most interviews, and they decide offers (#477): the person's own answers, or blanks. */
export const READY_TITLE = 'Be ready to say'
export const READY_NOTE =
  'Most interviewers ask these directly. The answers are yours, from what you told CareerOS. CareerOS gives no figures.'
export const READY_LEAVE = 'Why you are leaving'
export const READY_BLANKS = {
  notice: 'How soon you could start, in your words',
  pay: 'What you will ask for, in your words',
  place: 'Where you can work from, and whether you would move, in your words'
}
export const NO_STORY_YET = 'No story yet'
export const BUILD_A_STORY = 'Build a story'
export const buildStoryFor = (area: string) => `Build a story for: ${area}`
export const PRACTISE_THIS = 'Practise this'
export const SYSTEM_DESIGN_TITLE = 'If there is a system design round'
/** General advice, marked general: how such a round usually runs and how to prepare. No figures, studies or sources. */
export const SYSTEM_DESIGN_GENERAL = [
  'General advice, not about you: a system design round usually starts with a broad problem.',
  'Ask questions to narrow it, sketch the main parts, then talk through the trade-offs you would make and why.',
  'To prepare, practise out loud with one system you built or worked on yourself.'
]
export const INTERVIEWER = 'Interviewer'
// ───────── outreach plans (#357, docs/specs/networking.md): one step at a time, never a quota
export const OUTREACH_KIND = 'Outreach plan'
export const OUTREACH_TITLE = 'Your next step to reach someone'
export const OUTREACH_NOTE =
  'One step at a time. First the people you added who aren’t at one of your saved jobs, such as a search firm. Then for each job: someone you added who works there, your own network, an informational interview, then applying. Only contacts you add.'
/**
 * A step that starts from a person, not a job (#475): a search firm or recruiter is told what the person is looking
 * for; anyone else is asked for a conversation about the search.
 */
export const personStep = (name: string, company: string, search: boolean) =>
  search
    ? `When you're ready: tell ${name} at ${company} what you’re looking for, and ask for a conversation.`
    : `When you're ready: ask ${name} at ${company} for a conversation about your search.`
export const outreachStep = (
  way: 'referral' | 'network' | 'informational' | 'apply',
  company: string,
  role: string,
  name?: string
) =>
  way === 'referral'
    ? `When you're ready: ask ${name ?? 'your contact'} at ${company} for an introduction, or a conversation about the ${role} role.`
    : way === 'network'
      ? `When you're ready: ask the people you know who has worked at ${company}, or knows someone there.`
      : way === 'informational'
        ? `When you're ready: ask someone at ${company} who does this kind of work for a conversation about it.`
        : `When you're ready: apply for ${role} at ${company}, with a resume made for it.`
export const DRAFT_IT = 'Draft it'
export const OPEN_JOB = 'Open the job'
export const STEP_DONE = 'Done'
export const NOT_THIS_ONE = 'Not this one'
export const OUTREACH_EMPTY = 'That’s a step for every saved job. Add a job to keep going, whenever you’re ready.'
export const OUTREACH_WAITING =
  'The rest of your jobs wait for the day you picked to check back. They come back here on that day.'
// A check-back day the person picks on Done for an ask (#474): one date, never a count.
export const CHECK_BACK_ON = 'Check back on'
export const CHECK_BACK_HINT =
  'If you want a reminder, pick a day. This job waits until then, and Today shows it on that day. Leave it empty for none.'
/** The job's next step once the person picks a day to check back, kept as a step they set. */
export const checkBackStep = (
  way: 'referral' | 'network' | 'informational',
  company: string,
  role: string,
  on: string,
  name?: string
) =>
  way === 'referral'
    ? `Check back with ${name ?? 'your contact'} about the ${role} role at ${company} on ${on}.`
    : way === 'network'
      ? `Check back with the people you asked about ${company} on ${on}.`
      : `Check back about a conversation at ${company} on ${on}.`
export const OUTREACH_NO_JOBS =
  'An outreach plan works from your saved jobs still to apply for and the people you added, and there are none yet.'
// ───────── comparing offers (#358, docs/specs/offers.md): the person's own figures, never a market figure
export const OFFERS_KIND = 'Offers'
export const OFFERS_TITLE = 'Your offers side by side'
export const OFFER_FORM_KIND = 'Add an offer'
export const OFFER_KINDS = {
  base: 'Base pay',
  bonus: 'Bonus (a set amount)',
  'target-bonus': 'Target bonus',
  equity: 'Equity',
  'sign-on': 'Sign-on',
  other: 'Other'
} as const
export const PERIODS = { year: 'a year', month: 'a month', hour: 'an hour', once: 'once' } as const
export const OFFER_COMPANY = 'Company'
export const OFFER_ROLE = 'Role'
export const OFFER_JOB = 'For a saved job (optional)'
export const OFFER_ITEM = 'What it is'
export const OFFER_LABEL = 'Your name for it'
export const OFFER_AMOUNT = 'Amount'
export const OFFER_CURRENCY = 'Currency (three letters, such as USD, GBP or INR)'
export const OFFER_PERIOD = 'How often'
export const OFFER_INCLUDES = 'What it includes (optional)'
export const OFFER_VESTING = 'Vesting, in your words'
export const OFFER_CLIFF = 'Cliff, in your words (optional)'
export const OFFER_STRIKE = 'Strike price, in your words (optional)'
export const OFFER_SHARE_CLASS = 'Share class, in your words (optional)'
/** An executive offer's terms (#476), each in the person's own words. */
export const OFFER_TERMS_LEGEND = 'Other terms (optional)'
export const OFFER_TERM_LABELS = {
  severance: 'Severance',
  changeOfControl: 'Change of control',
  retention: 'Retention'
} as const
export const OFFER_TERM_FIELDS = {
  severance: 'Severance, in your words',
  changeOfControl: 'Change of control, in your words',
  retention: 'Retention, in your words'
} as const
export const OFFER_YOUR_WORDS = 'Your words'
export const NOT_GIVEN = 'Not in this offer'
export const ADD_ITEM = 'Add another figure'
export const REMOVE_ITEM = 'Remove this figure'
export const SAVE_OFFER = 'Save offer'
export const ADD_OFFER = 'Add an offer'
export const OFFER_SAVED = 'Offer saved.'
export const OFFER_CANCELLED = 'No offer added. You can add one any time.'
export const OFFER_REMOVED = (company: string) => `Removed the offer from ${company}.`
export const editOffer = (company: string) => `Edit the offer from ${company}`
export const removeOffer = (company: string) => `Remove the offer from ${company}`
export const FIRST_YEAR = 'First-year cash'
export const ONE_OFF = 'Of which one-off (sign-on)'
export const FROM_YOUR_FIGURES = 'From your figures'
export const YOUR_FIGURE = 'Your figure'
export const OFFERS_MIXED = 'These are in different currencies, so CareerOS hasn’t compared them.'
export const OFFERS_HOURLY = 'Hourly: not summed, since the hours aren’t known.'
export const OFFERS_EQUITY = 'Equity is shown as you typed it. CareerOS never puts a value on it.'
export const OFFERS_TARGET_BONUS = 'A target bonus isn’t in first-year cash: it’s a target, not a promise.'
export const OFFERS_TERMS = 'Terms are shown as you typed them. CareerOS doesn’t put a value on them.'
export const OFFERS_NOTE =
  'CareerOS has no salary data. Every figure here is one you typed, and every sum is made from them.'
export const NO_OFFERS = 'No offers yet. Add one with the figures from the offer letter.'
export const OFFER_PROBLEMS = {
  company: 'Add the company.',
  items: 'Add at least one figure.',
  amount: 'Each amount needs to be a number, such as 180000.',
  currency: 'Each currency needs to be a three-letter code, such as USD.',
  label: 'Give an “Other” figure your own name for it.',
  long: 'Some of your words are too long. Keep a strike price or share class under 80 characters, and each term under 400.'
} as const
/** The coach picker in a new, empty conversation (#352). */
export const TALK_TO = 'Talk to'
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
export const aboutCoach = (name: string) => `About the ${name}`
/**
 * The info panel: who writes what (design decision 4). Until the coach runtime ships, the coach's words are templates
 * set by CareerOS; Claude only reads the person's resume, links and each job's fit. It is never a person.
 */
export const notAPerson = (name: string) => `The ${name.toLowerCase()} isn't a person. Its ${COACH_WORDS}`
/** What the person's own messages are named, as a coach's are named by the coach (#438). */
export const YOU = 'You'
/** The quiet footer on each coach message: who wrote it. */
export const BY_CAREEROS = 'Written by CareerOS from your facts'
export const BY_CLAUDE = 'Claude wrote this, and CareerOS checked it against your facts'
export const CAREER_LEADS = [
  'Leads: the first week, jobs and fit, networking, follow-ups, resume and LinkedIn, screen prep and stories, and your first 90 days in a new job.',
  'Also: skills, gaps across your jobs and learning plans.'
]
export const SKILL_LEADS = [
  'Leads: skills, gaps across jobs and learning plans.',
  'Never recommends a course or link it has no source for, and keeps a search step in every week.'
]
export const CHECKED_FIRST = 'Everything it says about you is checked against your facts first.'
export const joined = (name: string) => `${name} joined. It sees this conversation.`
/** A coach that joined by a hand-over (#352) is told a short brief by code, never the transcript. */
export const joinedWithBrief = (name: string) => `${name} joined. It sees a short brief, not the conversation so far.`

// ───────── what the coaches say (general sentences cite no facts; the one that does is filled from a record)
export const CAREER_HELLO = "I'm the Career coach. I help with jobs, your resume and the people who can help."
export const SKILL_HELLO = "I'm the Skill coach. I help with your skills, the gaps across your jobs and learning plans."
export const INTERVIEW_HELLO =
  "I'm the Interview coach. I help you build stories from your facts, practise answers and get ready for one job's interview."
export const NETWORKING_HELLO =
  "I'm the Networking coach. I help you reach people at the jobs you saved, one step at a time."
/**
 * After an Offer coach turn about legal, severance, benefits, visa or tax topics, in the person's words or Claude's
 * reply (#360, PRD 9.8): added by code, never by Claude.
 */
export const NOT_LEGAL_ADVICE =
  'This is general information, not legal advice. An employment lawyer can tell you what your contract terms mean for you.'
export const NOT_FOR_SEVERANCE =
  'This is general information, not legal advice. The Offer coach is for your new offers, not for reviewing a severance deal from a job you’re leaving. An employment lawyer can tell you what its terms mean for you, and your benefits or HR contact can tell you what carries on and for how long.'
export const NOT_BENEFITS_ADVICE =
  'This is general information, not benefits advice. Your benefits or HR contact can tell you what your cover includes and what applies to you.'
export const NOT_VISA_ADVICE =
  'This is general information, not immigration advice. An immigration lawyer can tell you what applies to your visa or work permit.'
export const NOT_TAX_ADVICE =
  'This is general information, not tax advice. CareerOS doesn’t work out tax. A tax adviser or accountant can tell you what applies to you.'
export const OFFER_HELLO =
  "I'm the Offer coach. I help you read an offer, ask the right questions, and word a counter if you want one. Saying yes as it is is fine too."
export const yourRole = (title: string, organization: string) =>
  `Your facts include your role as ${title} at ${organization}.`
export const FOR_NOW = 'For now I can read your resume or a job you paste here, and tell you what the coaches will do.'
export const NOT_YET = "I can't answer open questions yet. Try one of these instead."
/** Once per conversation where Claude-written replies can't run (#334). */
export const GUIDED_NOTICE = 'Claude-written replies aren’t available here, so the coach uses set replies.'
/** Before the button for a step the router found that reads or asks Claude (#333): the person presses it to start. */
export const ROUTE_OFFER = 'Here is the step for that.'
export const ADD_RESUME_HOW =
  "Choose your resume file, drop it here or use the paperclip below. You can also paste its text. I'll add what I find to your profile, and you confirm each fact yourself."
/** After a link couldn't be read: the way round it, which the reply below it does. */
export const PASTE_TEXT_INSTEAD = "Copy the posting's text from the page and paste it here. I'll read it as a job."
export const PASTE_A_JOB = "Paste the job's link or the posting text here. Nothing is read until you choose."
export const OPEN_LATER = 'Open questions and advice from the coaches arrive in a later update.'
export const SAW_LINK = "That's a link. I won't open it until you say what it is."
export const SAW_POSTING = 'That looks like a job posting. I read it only if you ask.'
export const SAW_RESUME = 'That looks like a resume. I add it to your profile only if you ask.'
export const SAW_TEXT = "I've kept that as material to look at, not as your own words."
export const TALK_LATER = "I can't talk it through freely yet: open conversation arrives in a later update."
export const KEPT_AS_MATERIAL = 'It stays here as material, and nothing in it counts as a fact about you.'
export const READ_STOPPED = 'Stopped. Nothing more was read.'
export const NO_LINK = "I couldn't find a link in that message to read."

/** The words on each quick reply and suggestion. */
export const REPLY_WORDS: Record<ReplyId, string> = {
  'add-resume': 'Add my resume',
  'look-at-job': 'Look at a job',
  'what-can-you-do': 'What can you do?',
  'read-job': 'Read this job',
  'read-page': 'Read this page about me',
  'read-as-job': 'Read this as a job',
  'add-to-profile': 'Add this to my profile',
  'just-talk': 'Just talk about it',
  'open-profile': 'Open Profile',
  'open-jobs': 'Open Jobs',
  'mood-laid-off': 'Laid off or made redundant',
  'mood-searching': 'Been searching a while',
  'mood-changing': 'Changing fields',
  'mood-skip': 'Not now',
  'mood-working': 'Still working and looking',
  'mood-returning': 'Coming back after a break',
  'mood-military': 'Leaving the military',
  'mood-new': 'New graduate, or new to the country',
  'mood-other': 'Something else',
  'mood-hard': 'It’s been hard',
  'where-us': SEARCHING_WORDS.us,
  'where-uk': SEARCHING_WORDS.uk,
  'where-canada': SEARCHING_WORDS.canada,
  'where-india': SEARCHING_WORDS.india,
  'where-australia': SEARCHING_WORDS.australia,
  'where-elsewhere': SEARCHING_WORDS.elsewhere,
  'add-break': 'Add a career break',
  'add-credential': 'Add a credential',
  'add-clearance': 'Add a clearance',
  'my-pitch': 'Help with “Tell me about yourself”',
  'screen-prep': 'Prepare for the recruiter screen',
  'see-routes': 'Ways back in after a break',
  'explain-break': 'How do I explain my break?',
  'show-lines': 'Show the support lines',
  'see-sample': 'See a sample first',
  'just-ask': 'Just ask a question',
  'read-jobs': 'Read all (up to 10)',
  'draft-note': 'Draft a “who do you know?” note',
  'ask-skill-gap': 'Plan for a gap',
  'learn-first': 'What should I learn first?',
  'skill-map': 'What skills do my jobs ask for?',
  'to-skill': 'Switch to the Skill coach',
  'rethink-targets': 'Look at other roles',
  'draft-referral': 'Draft a referral ask',
  'got-a-name': 'Someone gave me a name',
  'nobody-yet': 'Nobody yet',
  'draft-informational': 'Draft an informational-interview request',
  'draft-follow-up': 'Draft a follow-up',
  'draft-school': 'Draft a note to your school',
  'see-flags': 'What might a reader ask about?',
  'roles-fit': 'What roles fit my background?',
  shortlist: 'Which three should I do this week?',
  'try-again': 'Try again',
  'paste-instead': 'Paste the text instead'
}

// ───────── The narrower-question fallback (PRD v2.1 sections 6.4 and 9.2 item 8, #330)
/**
 * Replaces a Claude-written message whose sentences mostly failed the check. The miss is the coach's, never the
 * person's (#455): it says so, and offers another way to ask.
 */
export const FALLBACK = 'I couldn’t answer that well from what’s saved. That one is my miss, not yours.'
/** Replaces a Claude-written message that was cut off (#455): a different reason, said plainly. */
export const CUT_OFF = 'That answer ended early, so I left it out. That one is my miss, not yours.'
/** Under either: another way on, never only posting tools. */
export const FALLBACK_NEXT = 'You can ask it a different way, or try one of these.'
/** The returner's wording (#455): nothing about thin facts, and the break help first. */
export const FALLBACK_RETURNER = 'I can’t say that from what’s saved yet. That one is my miss, not yours.'
/** The narrower questions offered under it, by conversation type: each an existing reply the guided engine answers. */
export const NARROWER: Record<'topic' | 'job' | 'returner', ReplyId[]> = {
  // About the person's own work and their network first, then the jobs (#455).
  topic: ['my-pitch', 'roles-fit', 'draft-note'],
  job: ['ask-skill-gap', 'draft-note', 'see-flags'],
  returner: ['explain-break', 'see-routes', 'roles-fit']
}

// ───────── Getting started (the first run as a conversation)
export const GETTING_STARTED = 'Getting started'
export const START_HELLO = 'I’m the Career coach.'
export const PRIVACY_LINE = 'What you choose here stays in your Claude account.'
export const HOW_ARE_YOU = 'Before anything else, how are things right now?'
export const WHERE_SEARCHING =
  'Where are you searching? I ask once. It sets what I say about work permits, pay and support.'
export const ENGLISH_ONLY = 'For now I can read only postings in English.'
export const LIMITED_HELP =
  'Country-specific help is limited outside the US, the UK and Canada, and I’ll say so when it is.'
/** Before the first upload (PRD 6.2 step 3). */
export const UPLOAD_WARNING =
  'Leave out your date of birth, photo, nationality, health, patient details, ID numbers and anything you’d not share with an employer.'
export const UPLOAD_WARNING_MILITARY = `${UPLOAD_WARNING} If you add an evaluation or a service record, leave out your service number and anything classified too.`
export const BREAK_OFFER =
  'If you want your time away to show, add it as a career break: dates and a label. Any reason you write stays private.'
export const CREDENTIAL_OFFER =
  'If you hold a licence, a certification or a degree recognised here, add it in Profile with its status, in your own words.'
/** Changing fields (#468): the Credential card is right here. */
export const CREDENTIAL_OFFER_HERE =
  'If you hold a licence or a certification for the field you’re moving into, add it here with its status, in your own words.'
/** Leaving the military, after Roles that fit (PRD 6.2). */
export const CLEARANCE_OFFER =
  'If you hold a security clearance, you can add it as a credential, in your own words, with its status. Only the level, never anything classified.'
export const ADD_CLEARANCE_HOW =
  'Write the clearance exactly as you would on an application, such as “Secret” or “TS/SCI”. Only you set its status.'
/** A new graduate or someone new to the country, after the credentials offer (PRD 6.2, 9.9, #583): asked once, for every job. */
export const WORK_QUESTIONS_INTRO =
  'Employers ask these first. I ask once and use your answers for every job, so a fit read won’t ask again. Your visa answers stay in your account and are never sent to Claude.'
export const WORK_QUESTIONS_KIND = 'Work permits'
export const authorisedIn = (country?: string) =>
  country ? workQuestion(country) : 'Are you authorised to work in the country you’re searching in?'
/** A short fixed acknowledgement for each answer to how the person is: warm, plain, no praise. */
export const MOOD_ACK = {
  'mood-laid-off': "I'm sorry. A layoff is a lot to take in, and it's fine to take this week slowly.",
  'mood-searching': 'A long search wears anyone down. We can look at what is worth your time.',
  'mood-changing': 'A change of field starts from the work you have already done, so we can start there.',
  'mood-skip': "That's fine. We can start wherever you like.",
  'mood-working': 'Searching while you work takes care. Nothing here ever contacts your employer.',
  'mood-returning': 'Coming back after time away is common, and the work you did before still counts.',
  'mood-military': 'Your service counts. We can put it in words civilian employers use.',
  'mood-new': 'Starting out, or starting again in a new country, is a lot. We can go one step at a time.',
  'mood-other': "That's fine. We can start wherever you like.",
  'mood-hard': "I'm sorry it's been hard. We can keep today small: one step, or none at all."
} as const
export const RESUME_OFFER =
  'When you are ready, I can read your resume and add what I find to your profile, for you to confirm.'
export const SAMPLE_WHILE =
  'The sample is a made-up person, with nothing to upload and nothing sent to Claude. When you come back, add your resume or ask a question.'
export const JUST_ASK = "Type your question below. I'll say plainly what I can and can't do with it yet."
export const CONFIRM_LATER =
  'Confirm them now or later. Until you do, a fit read can still use them, and marks them as needing your OK.'
export const PLAN_INTRO =
  'Here is a plan for this week. Nothing on it is urgent, and the second item is where we look at a job.'
export const DIRECTION_INTRO = 'Two questions you can answer now, later or not at all. A fit read uses your answers.'
export const GOT_A_JOB = "Got a job you're looking at? Paste the link or the text."
export const ADD_BY_HAND_LATER = 'You can add facts by hand on Profile.'

// ───────── wellbeing (PRD 9.6): fixed words, never Claude's
export const CRISIS_REPLY =
  "What you wrote matters more than anything here. You don't have to face it alone: these lines have someone to talk to now, at any hour."
export const DISTRESS_REPLY =
  'That sounds hard, and it makes sense to feel worn down. Keep today small: one thing is enough, or nothing at all. If it has gone on a while, talking to someone you trust or a professional can help.'
/** Said before DISTRESS_REPLY when the person speaks of a long search (PRD 9.6). */
export const LONG_SEARCH_LINE = 'A long search is tiring, and each rejection adds to it.'
export const WELLBEING_KIND = 'Support'
export const WELLBEING_TITLE = SUPPORT_TITLE
/** The support lines, with the person's country line second (PRD 9.6). */
export const wellbeingLines = supportLines
export const IM_SAFE = 'Close the support lines'
export const WELLBEING_DISMISSED = 'The support lines stay here if you need them.'
/** Under the support lines (#437): the way back, with nothing to do first. */
export const WELLBEING_CARRY_ON =
  'When you want to, you can carry on here where you left off, or come back another day. Nothing is lost.'
export const SHOW_LINES = 'Show the support lines'

// ───────── the First-week plan (fixed; "proud" names a record, "money" follows the country, and some are ticked from data)
export const FIRST_WEEK_KIND = 'First-week plan'
export const FIRST_WEEK_TITLE = 'This week, gently'
export const FIRST_WEEK_LABEL = 'First-week plan'
export const FIRST_WEEK = {
  resume: 'Add your resume when you’re ready, so the next steps use your own facts.',
  tell: 'Tell two or three people you trust what happened.',
  job: "Look at one job you're curious about.",
  dates: 'Write down your last day and the dates your pay and benefits end.',
  money: 'If money is a worry, look up what support your government offers people between jobs.',
  proud: "Note three pieces of work you're proud of.",
  break: "Do one thing each day that isn't the search."
} as const
export const proudAt = (organization: string) => `Note three pieces of work at ${organization} you're proud of.`
/**
 * The money item for each answer to "Where are you searching?" (PRD 6.5): where to look for help, as general
 * information only. Somewhere else, or no answer yet, gets the neutral line in FIRST_WEEK.
 */
export const FIRST_WEEK_MONEY: Record<Searching, string> = {
  us: 'If money is a worry, look up unemployment insurance in your state. Each state runs its own and says who can claim.',
  uk: 'If money is a worry, look up Universal Credit on GOV.UK to see whether you can claim it.',
  canada: 'If money is a worry, look up Employment Insurance (EI) with Service Canada to see whether you can claim it.',
  india:
    'If money is a worry, ask HR when your final settlement will be paid, and note the dates for your provident fund.',
  australia: 'If money is a worry, look up what Services Australia offers people looking for work.',
  elsewhere: FIRST_WEEK.money
}
/** Why an item is ticked already: what in the person's data shows it done. */
export const FIRST_WEEK_WHY = {
  resume: 'Your resume is in your profile.',
  linkedin: 'Your LinkedIn profile is in your profile.',
  job: "You've saved a job."
} as const
export const proudDone = (organization: string) => `Your profile has three achievements at ${organization}.`
export const LOOK_AT_A_JOB = 'Look at a job'
export const ADD_MY_RESUME = 'Add my resume'

// ───────── the direction card (what the 1.x first run asked first)
export const DIRECTION_KIND = 'Questions for you'
export const DIRECTION_TITLE = 'What you want next'
export const WANTS_LABEL = 'What kind of role do you want next?'
export const LIMITS_LABEL = "Anything you won't accept? (pay, location, hours)"
export const LIMITS_HINT = "You don't need to say why. This is sent to Claude with each fit read."
export const SAVE_ANSWERS = 'Save answers'
export const SKIP_QUESTIONS = 'Not now'
export const CHANGE_ANSWERS = 'Change answers'
export const DIRECTION_SKIPPED = 'Skipped. You can answer these at any time.'
export const youWant = (wants: string) => `You want: ${wants}`
export const youWontAccept = (limits: string) => `You won't accept: ${limits}`

// ───────── the Facts found card
export const FACTS_KIND = 'Facts found'
export const fromSource = (name: string) => `from ${name}`
export const factsTitle = (n: number, waiting: number) =>
  n === 0
    ? 'No facts from this are left.'
    : waiting === 0
      ? `${n === 1 ? '1 fact' : `${n} facts`}, all confirmed`
      : `${n === 1 ? '1 fact' : `${n} facts`}, ${waiting} waiting for you`
/** Above the facts (#432): confirming can wait. */
export const FACTS_CAN_WAIT = 'You don’t have to do these now.'
/** On a phone each group's facts fold behind this, so the card is a short summary first (#432). */
export const showFacts = (n: number) => `Show the ${n === 1 ? 'fact' : `${n} facts`}`
export const moreFrom = (name: string) => `More from ${name}`
export const allFrom = (name: string) => `From ${name}`
export const CONFIRM = 'Confirm'
export const REJECT = 'Reject'
export const EDIT = 'Edit'
export const CONFIRM_GROUP = 'Confirm group'
export const REWORDED = 'Reworded'
export const REWORDED_DIFF = 'Claude’s words against your resume’s. Check the change before you confirm.'
export const ADDED_WORDS = 'added'
export const REMOVED_WORDS = 'removed'
export const CREDENTIALS_GROUP = 'Licences, certifications and clearances'
export const UNDO = 'Undo'
// ───────── a card's reassurance lines. Its "What does this mean?" terms are the GLOSSARY in ../messages.ts.
export const GAP_REASSURE = "A gap is about this posting's wording, not about your worth."
export const FLAGS_REASSURE = 'Many people have dates like these. You decide what, if anything, to say about them.'
/** After confirming in the conversation: what was confirmed, and where else it can be changed. */
export const confirmedInChat = (n: number, label?: string) =>
  (n === 1 && label ? `Confirmed ${label}.` : `Confirmed ${n} facts.`) + ' You can change this later on Profile.'
export const CONFIRMED_WORD = 'Confirmed'
export const UNCONFIRMED_WORD = 'Needs your OK'
export const ALL_CONFIRMED = 'All confirmed'
export const confirmOne = (label: string) => `Confirm ${label}`
export const rejectOne = (label: string) => `Reject ${label}`
export const editOne = (label: string) => `Edit ${label} in Details`
export const confirmGroup = (group: string) => `Confirm group: ${group}`
export const rejectedCount = (n: number) => `Rejected (${n})`
export const undoGroup = (n: number, group: string) =>
  `Undo: bring back ${n === 1 ? 'the rejected fact' : `${n} rejected facts`} in ${group}`
export const groupCount = (n: number) => `· ${n}`
export const rewordedNote = (n: number) =>
  `${n} reworded by Claude: compare ${n === 1 ? 'it' : 'each'} with its source words and confirm ${n === 1 ? 'it' : 'them'} one by one.`
export const quoted = (q: string) => `“${q}”`

// ───────── the screen
export const NEW_CONVERSATION = 'New conversation'
export const CONVERSATION = 'Conversation'
export const MESSAGE = 'Message'
export const PLACEHOLDER = 'Paste a job, or pick one of the steps above'
export const HIDE_CHECKS = 'Hide checks'
export const HINT = 'Enter to send · Shift+Enter for a new line'
// Deleting one message (PRD 6.7, #215)
export const DELETE_A_MESSAGE = 'Delete a message…'
export const DELETE = 'Delete'
export const YOUR_MESSAGE = 'your message'
export const deleteThisMessage = (who: string) => `Delete this message, from ${who}`
export const MESSAGE_DELETED = `Deleted the message. ${KEPT}`
export const WHAT_SURVIVES = `Deleting a message removes only its words from this conversation. ${KEPT}`
export const DONE_DELETING = 'Done'
export const HINT_CTRL = 'Ctrl+Enter to send · Enter for a new line'
/** Beside the composer when the person types about a visa, their health or a patient (PRD 6.3). */
export const SENSITIVE_LINE =
  'What you type here is sent to Claude only if you have it read as a job or a resume. Deal-breaker answers never are.'
/** With Claude-written replies (#450, #583): what is typed is sent, while card answers stay in the account. */
export const SENSITIVE_LINE_CHAT =
  'What you type here is sent to Claude to write the reply. Your visa and deal-breaker answers on the cards stay in your account and are never sent to Claude — CareerOS uses them for your job reads. Leave out anything you would not share with an employer.'
/** The words that show it: fixed, checked by code. */
const SENSITIVE_WORDS =
  /\b(?:visa|sponsor\w*|immigration|green card|work permit|h-?1b|patient|diagnos\w*|medical|health|disab\w*|pregnan\w*)\b/i
/** Match OPT only as the visa term, never the verb in "opt in" or "opt out" (#583). */
const OPT_VISA = /\bOPT\b(?!(?:\s+(?:in|into|out|for|to)|-(?:in|out))\b)/
const OPT_PHRASE =
  /\b(?:(?:stem|f-?1|pre-completion|post-completion)\s+opt|opt\s+(?:ead|extension|status|clock|cap-?gap|card))\b/i
/** Whether the draft mentions a visa, health or patient topic (#450, #583). */
export const isSensitiveDraft = (text: string): boolean =>
  SENSITIVE_WORDS.test(text) || OPT_VISA.test(text) || OPT_PHRASE.test(text)
export const SEND = 'Send'
export const STOP = 'Stop'
export const ATTACH = 'Attach a file'
export const FILE_INPUT = 'Resume file'
export const REPLIES = 'Replies'
export const SUGGESTIONS = 'Suggestions'
export const SHOW_CHECKS = CHECKS_NAME
export const PASTED_LINK = 'Pasted link · read only if you choose'
export const PASTED_TEXT = 'Pasted text · material, not your own words'
export const GONE = "This conversation isn't here any more."
export const START_ONE = 'Start a new conversation'
export const reading = (name: string) => `Reading ${name}…`
export const READING_PASTE = 'Reading the pasted text…'
export const READING_LINK = 'Reading the page…'
export const RENAME = 'Rename'
export const RENAME_LABEL = 'Conversation name'
export const SAVE = 'Save'
export const CANCEL = 'Cancel'

// ───────── titles made by code
export const TAKES_A_MINUTE = 'This can take a minute.'
/** A conversation that read several jobs is titled by the first one (#219). */
export const andMore = (first: string, n: number) => (n === 1 ? `${first} and 1 more` : `${first} and ${n} more`)
export const PASTED_LINK_TITLE = 'A pasted link'
export const PASTED_TEXT_TITLE = 'Pasted text'

// ───────── limits
export const TOO_MANY_CONVERSATIONS =
  "You have 200 conversations, the most CareerOS keeps. Delete one you're done with to start another."
export const TOO_MANY_MESSAGES =
  'This conversation has 500 messages, the most one can hold. Start a new conversation to carry on.'
export const PASTE_TOO_LONG =
  "That's too long to keep in a conversation. Paste a shorter part, or add it on Profile or Jobs."

// ───────── checks
/** The line that ends a message: what it was checked against, and how many of those facts still need the person's OK. */
export const checkedAgainst = (n: number, needsOk = 0) =>
  `Checked against ${n} of your facts` + (needsOk ? `, ${needsOk} ${needsOk === 1 ? 'needs' : 'need'} your OK` : '')
export const CHECKED_TITLE = 'How this was checked'
export const CHECKS_EXPLAINED =
  'Every sentence about you is checked against your facts before it shows. A sentence that fails is left out, and you see that it was. The check reads facts and figures, not how big your role was.'
export const UNCONFIRMED_NOTE =
  'A coach may use facts that are still waiting for your OK, and marks each one that way. Confirm them on Profile or from a tag.'
/** Said at the reply when part of it was left out (#460): plainly that something was removed, and where to see why. */
export const leftOut = (n: number) =>
  n === 1 ? 'Part of this was left out. See why.' : `${n} sentences were left out. See why.`
/**
 * Why a sentence was left out: the rule it failed, never the sentence (#460: "the left-out sentence", never "it", so it
 * never reads as something the person said).
 */
export const RULE_WORDS: Record<ChatRule, string> = {
  'no-basis': "The left-out sentence didn't rest on any of your facts.",
  'unknown-record': "The left-out sentence pointed to a fact that isn't in your profile.",
  'rejected-record': 'The left-out sentence used a fact you rejected.',
  'number-not-in-records': "The left-out sentence had a figure that isn't in the facts it used.",
  'term-not-in-records':
    "The left-out sentence had a name or a word that isn't in the facts it used. If your work went by other words, add them to the fact in your own words on Profile.",
  'not-held': "The left-out sentence said you hold a credential that you haven't marked active.",
  // The chat rules (#328): a Claude-written sentence is shown only if it passes all of these.
  marker: "The left-out sentence didn't say which of your facts it used.",
  'unsent-record': 'The left-out sentence used a fact the coach wasn’t given.',
  'claims-confirmed': 'The left-out sentence said one of your facts was confirmed or checked.',
  negation: 'The left-out sentence said you lack something one of your facts shows.',
  'claims-target-job': 'The left-out sentence gave you the job’s title as if you already held it.',
  name: 'The left-out sentence named a person or company that isn’t in your facts. If it is another spelling of one of yours, add it under Other spellings on Profile.',
  count: 'The left-out sentence gave a count or a total that your facts don’t give.',
  filler: 'The left-out sentence used a worn-out phrase, such as “passionate”, instead of saying what you did.',
  link: 'The left-out sentence had a link or an email address you didn’t give.',
  'says-more': 'A second check found the left-out sentence said more than your facts.',
  pushes: 'The left-out sentence pushed you to do more when things are hard.',
  promises: 'The left-out sentence promised how things will turn out, which no one can know.',
  pay: 'The left-out sentence gave a pay figure or a percentage that isn’t in the posting or anything you told me.',
  pressure:
    'The left-out sentence told you what to do about an offer. Whether to accept, ask questions or counter is your choice.',
  fairness:
    'The left-out sentence brought up age, background or another personal trait, or weighed one. CareerOS never does.',
  visa: 'The left-out sentence stated a visa or immigration rule that I can’t check. Ask your school’s international office, an immigration adviser or the government’s own pages.'
}
/** A Claude-written reply that failed before anything was shown (#335), by what went wrong. */
export const RETRY_WORDS: Record<string, string> = {
  unavailable: 'Claude isn’t answering right now.',
  'rate-limited': 'Claude is busy. Wait a minute, then try again.',
  'too-long': 'This conversation is too long for one answer. Try a shorter question, or start a new conversation.',
  failed: 'Something went wrong with that answer.',
  declined: 'Claude didn’t answer that.'
}
export const RETRY_KIND = 'No answer'
export const TRY_AGAIN = 'Try again'
/** A rate limit keeps the person's message in the box (#335). */
export const RATE_LIMITED = 'Claude is busy. Your message is still in the box: send it again in a minute.'
/** The status line while Claude writes, and while a tool runs. */
export const WRITING = 'Writing…'
/** Said once when the person stops a Claude-written reply (#345). */
export const STOPPED = 'Stopped.'
export const usingTool = (what: string) => `Looking at ${what}…`
export const RULE_UNKNOWN = "It didn't pass the check against your facts."
export const GENERAL = 'general'
export const UNCONFIRMED = 'waiting for your OK'
export const REJECTED = 'rejected'
export const REMOVED = 'removed'
/** A fact tag's spoken name, kept short (#461); what pressing it does is its description, CHIP_HELP. */
export const factName = (label: string, state: string) => `Fact: ${label}. ${state}.`
/** The description every fact tag points to, said after its name. */
export const CHIP_HELP = 'Opens the fact in Details.'
/** Said once, on the first reply with tags in a conversation (#461). */
export const TAGS_EXPLAINED =
  'The tags after a sentence are the facts from your profile it rests on. Press one to see the fact and where it came from.'
export const STATE_WORDS = {
  confirmed: 'Confirmed',
  unconfirmed: 'Waiting for your OK',
  rejected: 'Rejected',
  removed: 'Removed'
}

// ───────── cards
export const ADDED_KIND = 'Added to your profile'
export const factsRead = (n: number) =>
  n === 1
    ? '1 fact is from this. Nothing is confirmed until you confirm it.'
    : `${n} facts are from this. Nothing is confirmed until you confirm it.`
export const SOURCE_GONE = 'This is no longer in your profile.'
export const REVIEW_IN_PROFILE = 'Review in Profile'

// ───────── the job conversation (one per job) and its cards
export const SAW_LINKS = (n: number) => `Those are ${n} links. I won't open any of them until you say so.`
export const readingJob = (n: number, total: number) => `Reading job ${n} of ${total}…`
export const readingFitFor = (company: string) => `Reading your fit for ${company || 'this job'}…`
export const BATCH_ASK =
  'Before I read the fits, a few questions only you can answer. Once you answer them, I read the rest.'
export const READING_JOB_LINK = 'Reading the job page…'
export const READING_POSTING = 'Reading the posting…'
export const CHECKING = 'Looking at your deal-breakers…'
export const checkingThen = (n: number) =>
  `Looking at your deal-breakers, then reading ${n === 1 ? '1 requirement' : `${n} requirements`} against your facts…`
export const jobRead = (title: string) =>
  `I read it as a job: ${title}. It has its own conversation, so everything about it stays in one place.`
export const ALREADY_HAVE = 'You already have this job, so I opened its conversation.'
export const JOB_HERE = 'This conversation is about this job. Its fit read, and anything else about it, stays here.'
export const READ_FAILED_HOW = 'You can still add it on the Jobs screen by its company and role.'
export const LINK_NOT_READ = "I couldn't read that page as a job."
export const POSTING_NOT_READ = "I couldn't read a job from that text."
export const NO_POSTING = "I couldn't find the posting in that message to read."
export const BEFORE_FIT = 'Before your fit read, a question or two only you can answer.'
export const ONE_MORE = 'One more must-have your profile doesn’t show. Your answer changes the read above at once.'
export const MORE_MUSTS = 'A few must-haves your profile doesn’t show. Your answers change the read above at once.'
export const NO_REQUIREMENTS_HERE =
  'This job has no requirements to compare yet. Open it and paste the posting text, then read the fit.'
export const stoppedAt = (what: string) =>
  `${what} is a deal-breaker here, so I stopped there instead of reading the rest.`
export const restsOnRole = (title: string, organization: string) =>
  `The read rests most on your role as ${title} at ${organization}.`
export const restsOnSkill = (name: string) => `Your facts list ${name}, which this job asks for.`
export const restsOnWork = (text: string) => `The closest match in your facts: ${text.replace(/[.\s]+$/, '')}.`
export const restsOnFact = (label: string) => `Your facts include ${label}.`
export const closestRole = (title: string, organization: string) =>
  `Your work as ${title} at ${organization} is the nearest you have to one of their asks.`
export const closestWork = (text: string) =>
  `The nearest you have to one of their asks: ${text.replace(/[.\s]+$/, '')}.`
export const SOME_UNCONFIRMED = 'Some facts this read rests on aren’t confirmed yet. Confirming them makes it firmer.'
export const GAPS_FIRST = 'The gaps on the card are where to look before you apply.'
export const batchDone = (read: number, total: number) =>
  read === total
    ? `I read all ${total} as jobs. Each has its own conversation: open one with Talk about this job.`
    : `I read ${read} of ${total} as jobs. Each has its own conversation: open one with Talk about this job.`
export const batchStopped = (read: number, total: number) =>
  `Stopped. ${read} of ${total} ${read === 1 ? 'is' : 'are'} read and kept; nothing more was read.`
export const RUN_BUSY =
  'Another set of jobs is being read, here or in another tab. Wait for it to finish, then try again.'

// The Continue card: a batch that stopped partway when the page closed
export const RUN_KIND = 'Jobs to read'
export const runPaused = (done: number, total: number) =>
  `Reading these jobs stopped partway. ${done} of ${total} ${done === 1 ? 'is' : 'are'} done.`
export const runGoing = (done: number, total: number) =>
  `Reading these jobs. ${done} of ${total} ${done === 1 ? 'is' : 'are'} done.`
export const runFinished = (done: number, total: number) => `Finished. ${done} of ${total} read.`
export const runLeft = (done: number, total: number) => `Left as it was. ${done} of ${total} read.`
export const RUN_WAITING = 'Waiting on your answers above. Continue reads the fits that don’t need them.'
export const RUN_OUTDATED = 'CareerOS was updated since, so the rest starts again. What was read is kept.'
export const CONTINUE = 'Continue'
export const START_AGAIN = 'Start again'
export const LEAVE_IT = 'Leave it'

// The Job card
export const JOB_KIND = 'Job'
export const MUST_HAVES = 'Must-haves'
export const NICE_TO_HAVES = 'Nice to have'
export const NO_REQUIREMENTS_YET = 'No requirements were read from this posting.'
export const OPEN = 'Open'
export const openJob = (title: string) => `Open ${title} in Details`
export const READ_MY_FIT = 'Read my fit'
export const TALK_ABOUT = 'Talk about this job'
export const talkAbout = (title: string) => `Talk about this job: ${title}`
export const REMOVE = 'Remove'
export const removeJob = (title: string) => `Remove ${title}`
export const jobRemoved = (title: string) => `Removed ${title}, with its fit read and resumes.`
export const undoRemove = (title: string) => `Undo: put back ${title}`
export const JOB_GONE = 'This job is no longer in your list.'

// The Question for you card
export const QUESTION_KIND = 'Question for you'
export const QUESTIONS_KIND = 'Questions for this job'
export const questionsTitle = (company: string) => `What ${company} asks first`
export const changeAnswerTo = (q: string) => `Change your answer: ${q}`
// The Fit read card's sponsorship and "may not be needed" parts (PRD 6.5, 9.7, 9.9)
export const SPONSORSHIP = 'Sponsorship'
export const NEEDS_SPONSOR = ' You said you’ll need sponsorship.'
export const NO_SPONSOR_NEEDED = ' You said you won’t need sponsorship.'
export const MAY_NOT_NEED = 'May not be needed for the job'
export const MAY_NOT_NEED_LINE = 'Postings often ask for these without needing them. They aren’t gaps.'
export const stillCare = (company: string) => `I still care about ${company}`
export const answerTo = (answer: string, question: string) => `${answer}: ${question}`
export const youSaid = (answer: string) => `You said: ${answer}.`
export const CHANGE_ANSWER = 'Change your answer'
export const QUESTION_GONE = 'This question is no longer asked: the job or its requirement has changed.'
// A batch's questions, asked once for several jobs (PRD 9.9)
export const BATCH_QUESTIONS_KIND = 'Questions for these jobs'
export const BATCH_QUESTIONS_TITLE = 'What these jobs ask first'
export const forJobs = (companies: string) => `For ${companies}.`
export const BATCH_ANSWER_NOTE = 'One answer counts for every job it names.'
// The Fit read card's questions about a gap (PRD 9.7): a degree, and years in a field. Kept for this job only.
export const DEGREE_QUESTION = 'Is your experience usually accepted in its place?'
export const ROLES_QUESTION = 'Which of your roles count toward this?'
export const USE_ROLES = 'Count these roles'
export const NO_ROLES = 'Add your roles to your profile, with their dates, to count them here.'
export const GAP_ANSWER_KEPT = 'Kept for this job only. It is never sent to Claude.'

// The Fit read card
export const FIT_KIND = 'Fit read'
export const GAPS = 'Gaps'
export const MUST_HAVE_TAG = 'Must-have'
export const NICE_TAG = 'Nice to have'
export const RELATED_WORK = 'Related work'
export const NEXT_STEP_LEAD = 'Next step:'
export const TAILOR = 'Tailor a resume'
export const tailorFor = (title: string) => `Tailor a resume for ${title}`
export const openFit = (title: string) => `Open the fit read for ${title} in Details`

// The Batch summary card (PRD 6.5, #205): every job in the batch, sorted by verdict
export const BATCH_KIND = 'Batch summary'
export const BATCH_GROUPS = {
  apply: 'Apply',
  'apply-with-referral': 'Apply, with a referral',
  skip: 'Skip',
  questions: 'Questions to answer first',
  unread: 'Fit not read yet'
} as const
export const TOP_GAP = 'Top gap:'
export const NEXT_LEAD = 'Next:'
export const openJobIn = (title: string) => `Open ${title}`
export const BATCH_REASSURE =
  'Sorted by CareerOS from each job’s deal-breakers and latest fit read. It changes as you answer and read.'
export const batchTitle = (read: number, total: number) => `${read} of ${total} read as jobs`
export const batchNotRead = (n: number) =>
  n === 1 ? '1 couldn’t be read; the reason is above.' : `${n} couldn’t be read; the reasons are above.`
export const batchLeft = (n: number) =>
  n === 1 ? '1 was not read, because you stopped.' : `${n} were not read, because you stopped.`
export const jobsGone = (n: number) =>
  n === 1 ? '1 job from this batch was removed.' : `${n} jobs from this batch were removed.`

// ───────── the Skill coach: hand-overs, gaps across jobs, your words and learning plans (docs/specs/chat.md)
// Every sentence here is general or cites the record it names. None names a course, a provider or a link.
export const HANDOVER_KIND = 'Switch coach'
/** The Hand-over card (#352): the coach that can help, what it leads, and what it will see. */
export const handoverTitle = (name: string) => `The ${name} can help with this.`
export const handoverNote = (scope: string) =>
  `${scope}. If you switch, it sees a short brief: this conversation's job, if any, and the facts used so far. Not the messages.`
/** Stay with the coach the person is talking to, with any coach (#352). */
export const stayed = (name: string) => `Staying with the ${name}. Ask me anything here.`
export const SWITCH = 'Switch'
export const STAY = 'Stay'
export const switchTo = (name: string) => `Switch to the ${name}`
export const stayWith = (name: string) => `Stay with the ${name}`
/** A gap asked about from one job's fit read: that job's gap first, then the way in (#201). */
export const thisJobGap = (gap: string) =>
  `For this job, the gap to start with is ${gap}. Here it is with the gaps across your jobs.`
export const THEN_WAY_IN =
  'Learning can run alongside the search. The next step on this job is still to reach someone there.'
export const stayTop = (gap: string) => `Short version: of what your saved jobs ask for, ${gap} comes up most often.`
export const STAY_NO_GAPS =
  'Short version: none of your fit reads has found a gap yet, so there is nothing to learn for them yet.'
export const SKILL_ANYTIME = 'The Skill coach can make a learning plan whenever you want.'
export const NEEDS_JOBS =
  'I work from your saved jobs, and there are none yet. Paste a job’s link or text here, and once its fit is read I can show the gaps across your jobs.'
export const START_WITH_WORDS =
  'Start by describing that in your own words. Then a short piece of hands-on work can cover the rest.'
export const rethinkMost = (gap: string) =>
  `${gap} is a must-have in most of your jobs, and it usually comes with a role rather than a course. It may be worth looking at other roles too.`
export const PLAN_KEEPS_SEARCH =
  'Each week of a learning plan keeps one search step, so learning doesn’t hold up applying.'
export const RETHINK_ROLE = 'Some gaps come only with a role that has them, and no course closes them.'
export const RETHINK_HOW =
  'Roles a step closer often ask for them only as a nice-to-have. Your answers below are what a fit read uses, and Jobs is where to look again.'

// The Gaps across jobs card
export const GAPS_KIND = 'Gaps across jobs'
export const savedJobs = (n: number) => (n === 1 ? '· 1 saved job' : `· ${n} saved jobs`)
export const gapsTitle = (n: number) => (n === 1 ? '1 gap, most-asked first' : `${n} gaps, most-asked first`)
export const GAPS_LABEL = 'Gaps'
export const NO_JOBS_TITLE = 'No saved jobs yet'
export const NO_READS_TITLE = 'No fit reads yet'
export const NO_READS =
  'Gaps come from fit reads. Read the fit of a saved job, and the requirements no fact meets show here.'
export const NO_GAPS_TITLE = 'No gaps in your fit reads'
export const NO_GAPS =
  'Every requirement your read jobs ask for is met by a fact, or is something only you can say, such as where you can work.'
export const gapCount = (must: number, nice: number, of: number) =>
  [
    ...(must ? [`Must-have in ${must} of ${of} ${of === 1 ? 'job' : 'jobs'}`] : []),
    ...(nice ? [`${must ? 'nice' : 'Nice'} to have in ${nice} of ${of} ${of === 1 ? 'job' : 'jobs'}`] : [])
  ].join(', ')
export const unreadJobs = (n: number) =>
  n === 1
    ? '1 saved job has no fit read yet, so it isn’t counted.'
    : `${n} saved jobs have no fit read yet, so they aren’t counted.`
export const moreGaps = (n: number) =>
  n === 1 ? '1 more gap is on your jobs’ fit reads.' : `${n} more gaps are on your jobs’ fit reads.`
export const GAP_KINDS = {
  related: 'Related work',
  learnable: 'Learnable in weeks',
  role: 'Usually learned in a role',
  unknown: 'Kind not known'
} as const
export const DESCRIBE_IT = 'Describe it in my own words'
export const MAKE_PLAN = 'Make a learning plan'
export const RETHINK = 'Look at other roles'
export const forGap = (action: string, gap: string) => `${action}: ${gap}`

// The shortlist card (docs/specs/chat.md, #303): its groups and notes are in features/messages.ts
export const shortlistTitle = (n: number) =>
  n === 0
    ? 'Nothing to apply for this week yet'
    : n === 1
      ? '1 job to apply for this week'
      : `${n} jobs to apply for this week`
export const NOTHING_READ = 'No fit reads yet'

// The Skill map card (docs/specs/skills.md)
export const SKILL_MAP_KIND = 'Skill map'
export const skillMapTitle = (n: number) => (n === 1 ? '1 skill from your facts' : `${n} skills from your facts`)
export const ASKED_LABEL = 'Your jobs ask for these'
export const NOT_ASKED_LABEL = 'In your facts, not asked for yet'
export const askedBy = (companies: string) => `Asked for by ${companies}`
export const NONE_ASKED = 'No fit read has met a requirement with one of your skills yet.'
export const NO_SKILLS_TITLE = 'No skills in your facts yet'
export const NO_SKILLS =
  'Skills come from your resume and Profile. Add one there, and it shows here with the jobs that ask for it.'
export const SKILL_MAP_NOTE = 'From your facts and your jobs’ latest fit reads. A fact you rejected is left out.'
export const moreSkills = (n: number) => (n === 1 ? '1 more skill is in Open.' : `${n} more skills are in Open.`)
export const OPEN_SKILL_MAP = 'Open the skill map in Details'
export const topLearnable = (gap: string) => `The most-asked gap you could learn in weeks: ${gap}.`

// The Bridge wording card
export const BRIDGE_KIND = 'Your words'
export const bridgeTitle = (gap: string) => `In your words, for ${gap}`
/** A Your words card for a role from the Bridge offer, which has no gap. */
export const BRIDGE_ROLE_TITLE = 'This role in your words'
export const BRIDGE_INTRO = 'Write it the way you’d say it to someone in the new field.'
export const BRIDGE_YOURS = 'I check it stays true to your fact, but the words are yours.'
export const YOUR_FACT = 'Your fact'
export const IN_YOUR_WORDS = 'In your words'
export const BRIDGE_HINT =
  'Ordinary words and the job’s words are free. A figure, a name or a bigger title must already be in your fact.'
export const SAVE_AS_MINE = 'Save as my words'
export const DISMISS = 'Dismiss'
export const SAVED_WORDS = 'Saved as your words'
export const editWords = (text: string) => `Edit your words in Details: ${text}`
export const BRIDGE_DISMISSED = 'Dismissed. Your fact stays as it is.'
export const BRIDGE_GONE = 'That fact is no longer in your profile.'
export const SAVED_YOURS = 'Saved as your words. A resume tailored for these roles can use them.'
export const SUGGESTIONS_LABEL = 'Words the new field often uses'
export const SUGGESTION_TAG = 'Suggestion'
/** Wordings Claude suggested for a fact, each checked against it (#336). */
export const SUGGESTED_LABEL = 'Suggested wordings'
export const SUGGESTED_TAG = 'Suggested'
export const SUGGESTED_NOTE =
  'Claude suggested these, and CareerOS checked each keeps to your fact. Pick one to edit it, or write your own. Nothing is saved until you save it.'
export const wordingLabel = (w: string) => `Use this wording: ${w}`
export const SUGGESTIONS_NOTE =
  'Suggestions from a fixed word list, not facts. They change the words, never what you did.'
export const swapWord = (from: string, to: string) => `“${to}” for “${from}”`
export const swapWordLabel = (from: string, to: string) => `Use the suggestion “${to}” in place of “${from}”`

// The Bridge offer (PRD 6.2 step 5): after Facts found, for changing fields, leaving the military or a break
export const BRIDGE_OFFER_INTRO =
  'A new field often uses other words for the same work. You can describe a role the way you’d say it there, and I check it stays true to your facts.'
export const BRIDGE_OFFER_TITLE = 'Roles you could describe in your own words'
export const BRIDGE_OFFER_LABEL = 'Roles to describe in your own words'
/** The role the person wants, or this, names the field. */
const NEW_FIELD = 'your new field’s'
export const fieldOf = (wants?: string) => wants?.trim() || NEW_FIELD
export const sayThisIn = (field: string) => `Say this in ${field} words?`
export const sayRoleIn = (role: string, field: string) => `Say ${role} in ${field} words`
export const BRIDGE_OFFER_DONE = 'Every role from this resume has a plain-words title or your words now.'
export const NOT_NOW = 'Not now'
export const BRIDGE_OFFER_DISMISSED = 'Not now. You can describe any fact in your own words from Profile.'

// The Roles that fit card (PRD 6.2 step 6)
export const ROLES_KIND = 'Roles that fit'
export const ROLES_TITLE = 'Roles your facts point to'
export const ROLES_INTRO = 'Here are some role titles to aim for, from your facts. Pick one, change it, or skip this.'
export const ROLES_REASSURE = 'Code matched these from a fixed word list. They are suggestions, not a judgment of you.'
/** When the word list matches nothing, the card offers the person's own recent titles (#299). */
export const ROLES_REASSURE_OWN =
  'These are titles from your own roles, most recent first. They are suggestions, not a judgment of you.'
export const ROLES_NONE =
  'Your facts don’t point to a role title I can suggest. You can name the role you want in the questions below.'
/** Beside a word-map role that only one of the person's facts points at (#441): honest about how thin it is. */
export const ONE_FACT = 'Based on one fact'
export const BECAUSE = 'From'
export const AIM = 'Aim for this'
export const aimLabel = (title: string) => `Aim for ${title}`
export const editRoleLabel = (title: string) => `Edit the title ${title}`
export const ROLE_TITLE_LABEL = 'Role title'
export const aimingFor = (title: string) =>
  `You’re aiming for ${title}. Saved as the role you want; change it any time.`
export const ROLES_DISMISSED = 'Dismissed. Tell me the role you want whenever you like.'
export const DISMISS_ROLES = 'Dismiss these suggestions'

// The Learning plan card
export const PLAN_KIND = 'Learning plan'
const WEEK_WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']
export const planTitle = (gap: string, weeks = 3) => `${WEEK_WORDS[weeks] ?? 'Three'} weeks toward ${gap}`
export const planFor = (companies: string) => `For the jobs that ask for it: ${companies}.`
export const PLAN_LABEL = 'Learning plan steps'
export const MEANWHILE = 'Meanwhile:'
export const week = (n: number, step: string) => `Week ${n}. ${step}`
export const planRead = (companies: string, one: boolean, gap: string) =>
  `Read how ${companies} ${one ? 'describes' : 'describe'} ${gap}, and write down the tasks it covers.`
export const THOSE_JOBS = 'the jobs that ask for it'
export const PLAN_DO =
  'Do one small piece of hands-on work that uses it, and note what you did and what got in the way.'
export const PLAN_DO_MORE = 'Take that work one step further, and note what you can do now that you couldn’t before.'
export const PLAN_WRITE =
  'Write down what you did in your own words, so you can add it to your profile and talk about it in an interview.'
export const meanwhileApply = (title: string) => `apply to ${title}.`
export const MEANWHILE_LOOK = 'look at one new job and decide whether to apply.'
export const meanwhileContact = (contact: string, company: string) =>
  `ask ${contact}, the contact you added, about ${company}.`
export const meanwhileWho = (company: string) => `ask two or three people who they know at ${company}.`
export const MEANWHILE_WHO = 'ask two or three people who they know at a company on your list.'
export const meanwhileFollow = (company: string) => `follow up on ${company} if you haven’t heard back.`
export const MEANWHILE_FOLLOW = 'follow up on any application with no reply after a week.'
export const NO_COURSES = 'I left out courses and links, because I don’t have a source for one I’d stand behind.'
export const HANDS_ON = 'Hands-on work you can describe later is worth more in an interview anyway.'
export const OPEN_PLAN = 'Open the plan in Details'
export const removePlan = (gap: string) => `Remove the plan for ${gap}`
export const PLAN_REMOVED = 'You removed this plan.'
export const undoPlan = (gap: string) => `Undo: bring back the plan for ${gap}`

// The First 90 days card (#361, docs/specs/plans.md): fixed steps, grouped by month, for a job the person accepted.
export const FIRST_90_KIND = 'First 90 days'
export const first90Title = (company: string) => `Your first 90 days at ${company}`
export const FIRST_90_LABEL = 'First 90 days steps'
export const month = (n: number, step: string) => `Month ${n}. ${step}`
export const FIRST_90_NOTE = 'Take it at your own pace. Skip or change any step: it’s a guide, not a test.'
export const SAVE_FIRST_90 = 'Save this plan'
export const saveFirst90 = (company: string) => `Save the plan for your first 90 days at ${company}`
export const FIRST_90_SAVED = 'Saved. Today shows these steps too.'
export const FIRST_90_INTRO =
  'Congratulations on the new job. Here is a plan for your first few months, from the job’s own requirements.'
export const FIRST_90_NOT_YET =
  'Once you accept an offer, mark that job Accepted on Jobs, and I can make a plan for your first 90 days there.'
export const FIRST_90_HANDOVER = 'Congratulations. The Career coach helps with the first 90 days in a new job.'
export const FIRST_90_STEPS = {
  manager:
    'In your first week, agree with your manager what good looks like in your first few months, get it in writing, and ask when your first formal review is, or when any probation ends.',
  thanks:
    'In your first week, tell the people who helped you, such as anyone who referred you, people you talked to and the recruiter, where you landed, and thank them.',
  basics: 'Ask what training, system access, safety or compliance steps the role needs, and when each is due.',
  'one-to-one': 'Set up a regular one-to-one with your manager, to talk about how it is going.',
  people: 'Meet the people you will work with most, and ask each what they need from you.',
  deciders: 'Find out who makes the decisions about your work, and how they like to hear from you.',
  learn: (req: string) => `Ask for one recent example of how the team does this part of the job: “${req}”.`,
  learnAny: 'See how the team plans and tracks its work, and ask for one recent example.',
  'gap-who': (req: string) =>
    `Find someone who knows this part of the job well, and ask how it is done here: “${req}”.`,
  own: 'Agree with your manager one thing you will own, and how you will both know it went well.',
  strength: (req: string) =>
    `Where it helps the team, offer what you already know about this part of the job: “${req}”.`,
  small: 'Finish one small piece of work from start to end, and share it.',
  'gap-do': (req: string) => `Do one small piece of work on this part of the job, and ask for feedback: “${req}”.`,
  'check-in': 'Ask your manager what is going well and what to change.',
  record: 'Write down what you did in your own words, and add it to your profile.'
}

// ───────── drafts, contacts and the way in (PRD 6.5, 9.10; docs/specs/chat.md)
// The drafts' words are fixed templates here; code fills them from the job, the contact and the records, never Claude.

// What the coach says around a draft
export const WHO_INTRO = 'Here is a short note that asks a few people you know for a name, and nothing more.'
export const ONE_AT_A_TIME =
  'Send it to people one at a time rather than as a group message. A direct ask gets more answers.'
export const AFTER_THE_NOTE =
  'If someone gives you a name, tell me who in your own words. If nobody does, an informational chat is next.'
export const TYPE_THE_NAME =
  'Type who it is in your own words: their name, where they work and how you know them. I save a contact only from what you type, never from anything pasted.'
export const NOBODY_THEN =
  'That happens. Next, try an informational chat: a short note to someone who works there, asking about their work, not for a job.'
export const INFO_INTRO =
  'Here is a note to someone who works there. It asks about their work, never for a job or a referral.'
export const INFO_HOW =
  'Find someone on the team through the company’s page or a professional network, and send it to one person at a time.'
export const referralFor = (first: string) => `Here is a referral ask ${first} can act on in a minute.`
export const SCHOOL_INTRO =
  'Your school, alumni group or career office may know someone there. Here is a note that asks them for a name.'
export const FOLLOW_INTRO = 'Here is a short follow-up. It names the role and when you applied, and adds one new thing.'
export const NO_JOB_FOR_DRAFT =
  'A draft is for one job. Open the job’s own conversation and draft it from its fit read.'
export const NO_CONTACT_FOR_REFERRAL =
  'You haven’t added a contact at this company yet, so I drafted the “who do you know?” note instead.'

// The Draft message card
export const DRAFT_KINDS = {
  who: 'Draft message · “who do you know?”',
  referral: 'Draft message · referral ask',
  informational: 'Draft message · informational interview',
  'follow-up': 'Draft message · follow-up',
  school: 'Draft message · school or alumni group',
  search: 'Draft message · a note about your search',
  accept: 'Draft message · saying yes to an offer',
  counter: 'Draft message · a counter',
  questions: 'Draft message · questions about an offer'
} as const
/** The titles of the replies to an offer (#360). */
export const acceptTitle = (company: string) => `Saying yes to ${company}`
export const counterTitle = (company: string) => `A counter to ${company}`
export const offerQuestionsTitle = (company: string) => `Questions for ${company}`
/** A note about the search whose contact was removed (#475). */
export const SEARCH_TITLE = 'A note about your search'
export const WHO_TITLE = 'A note to a few people you know'
export const SCHOOL_TITLE = 'A note to your school, alumni group or career office'
export const referralTitle = (name: string, company: string) => `To ${name} at ${company}`
export const infoTitle = (company: string) => `A note to someone at ${company}`
export const followTitle = (title: string) => `A follow-up on ${title}`
export const draftLabel = (kind: string, title: string) => `${kind}: ${title}`
export const DRAFT_CHECKS = 'Checks on this draft'
export const COPY = 'Copy'
export const DONE = 'Done'
export const UNDO_EDIT = 'Undo my edit'
export const YOUR_EDIT = 'Your edit'
export const COPIED = 'Copied. Paste it wherever you send it.'
export const SELECTED = 'Selected. Press Ctrl+C, or ⌘C on a Mac, to copy it.'
export const COPY_WAITS = 'Copy turns on once each sentence is settled.'
export const EDIT_HINT = 'Edit the words, then press Done. The checks run again on what you wrote.'
export const DRAFT_GONE = 'This job is no longer in your list, so its draft is gone.'
export const OFFER_DRAFT_GONE = 'This offer is no longer in your list, so its draft is gone.'
export const CONTACT_GONE_DRAFT = 'The contact this draft was for is no longer saved.'
export const CONFIRM_THIS_FIRST = 'Confirm this first'
/** Under a draft Claude worded (#344): which sentences are Claude's and which are CareerOS's. */
export const DRAFT_WORDED =
  'Claude worded the sentences about your work, and CareerOS checked each against your facts. The greeting, the ask, the easy no and the sign-off are CareerOS’s.'
// ───────── recruiter-screen prep (#338)
export const PREP_KIND = 'Screen prep'
export const prepTitle = (role: string, company: string) => `Recruiter screen: ${role} at ${company}`
export const PREP_INTRO =
  'Here is a sheet for a first call with the recruiter. The answers about work, place, notice and pay are yours, filled in from what you told me.'
export const PREP_NO_JOB = 'Screen prep is for one job. Open that job’s conversation, or look at a job first.'
export const PREP_QUESTIONS = 'What they’ll likely ask'
export const PREP_YOURS = 'Your answers on the deal-breakers'
export const PREP_NO_QUESTIONS = 'These general questions come up in most first screens.'
/** The fixed questions a first screen usually asks, when Claude doesn't write the sheet's own. */
export const PREP_GENERAL = [
  'Tell me about yourself.',
  'Why are you interested in this role?',
  'Why are you looking to leave, or why did you leave, your last role?',
  'What are you looking for in your next role?',
  'What are your salary expectations? Your pay line above has your own figure and the posting’s range.',
  'Where are you in your search? Any other interviews or offers?',
  'Do you have any questions for me?'
]
/** A question about why the person left, which gets its own fixed help (#465). */
export const ASKS_WHY_LEAVE = /\bwhy\b.*\bleav(?:e|ing)\b|\bwhy did you leave\b/i
/** The help under "Why did you leave?": a shape with blanks, never a reason from CareerOS (#465). */
export const LEAVE_HELP =
  'One way to answer, in your own words: “My role at [company] ended in [month] because [the reason, briefly, such as a restructuring]. Since then I have [what you have done]. Now I am looking for [what you want next].” Keep it short and say nothing against anyone.'
export const PREP_NOTE =
  'The answers about work, place, notice and pay come from what you told CareerOS. They are never sent to Claude. No market pay figures are used.'
export const prepRule = (rule: 'pay' | 'facts') =>
  rule === 'pay'
    ? 'Pay uses only your own figure and the posting’s range.'
    : 'Every outline sentence about you rests on a fact you confirmed.'
// ───────── searching outside the US (#340, PRD 7 and 9.8): fixed general lines, never advice, with who to ask.
export const CANADIAN_EXPERIENCE = [
  '“Canadian experience” usually means employers want to see that you know the words, tools and standards used in your field in Canada.',
  'Work you did elsewhere counts. Describe it in the words Canadian postings use, and add anything you have done in Canada, paid or volunteer.',
  'A regulated job is one you need a licence for, such as engineer, nurse or electrician. Each province has its own regulator for each such job, and it says how your licence and degree are recognized: search for your job’s name, the word “regulator” and your province. In other jobs, a credential assessment can help an employer read your degree.',
  'In some provinces, such as Ontario, human rights rules say an employer generally can’t make Canadian experience a firm requirement. This is general information, not advice: a settlement agency or an employment lawyer can tell you what applies where you live.'
]
export const UK_CV = [
  'A UK CV is often two pages, unless the employer says otherwise: your contact details, a short profile, your experience with the newest first, then education and skills.',
  'Most UK employers don’t expect a photo, your date of birth, marital status or nationality. Say whether you have the right to work in the UK if a posting asks. Equal opportunities forms are separate and optional.',
  'If your job needs registration, such as with the NMC for nurses, put your registration number on the CV.',
  'For the NHS and other public jobs, the supporting statement matters as much as the CV: give a real example for each essential point of the person specification, because what you don’t show can’t be shortlisted.',
  'For visas or your right to work, this is general information, not advice: check GOV.UK or ask a regulated immigration adviser.'
]

/** The fixed words of the code-filled lines, by where the person is searching (#340: the UK and Canada). */
export const PREP_LINES = (searching?: Searching) => ({
  workLabel: searching === 'uk' ? 'Right to work' : searching === 'us' ? 'Work authorization' : 'Work authorisation',
  workYes: (country?: string) =>
    searching === 'uk'
      ? `You said you have the right to work in ${country ?? 'the UK'}.`
      : `You said you are ${authorisedWord(country)} to work in ${country ?? 'the country of this job'}.`,
  workNo: (country?: string) =>
    searching === 'uk'
      ? `You said you don’t have the right to work in ${country ?? 'the UK'} yet.`
      : `You said you are not ${authorisedWord(country)} to work in ${country ?? 'the country of this job'} yet.`,
  workUnknown: 'You haven’t said yet. Answer it once, and it is used for every job.',
  sponsorLabel: 'Sponsorship',
  sponsorYes: 'You said you will need them to sponsor you.',
  sponsorNo: 'You said you won’t need sponsorship.',
  sponsorUnknown: 'You haven’t said whether you will need sponsorship.',
  /** Under "you won't need sponsorship" (#466): the answer covers the whole job, not only today. */
  sponsorHelp:
    'Answer for the whole time you’d expect to be in the job, not only today. If you’re not sure whether you’ll need sponsorship later, your school’s international office or an immigration adviser can tell you.',
  /** When the person needs sponsorship and the posting is silent (#466). */
  askEarly: 'Ask early in the call whether they sponsor, so neither of you spends time on a role that can’t work.',
  postingSays: (says: string) => (/^the posting/i.test(says) ? `${says}.` : `The posting: ${says}.`),
  placeLabel: 'Location and office',
  place: (where: string) => `The posting says: ${where}.`,
  youLive: (home: string) =>
    `Your profile says you live in ${home}: be ready to say whether you would move or commute. That answer is yours to give.`,
  fromPostingAndProfile: 'From the posting and your profile',
  noticeLabel: 'Notice period',
  notice: (words: string) => (/^can start now$/i.test(words) ? 'You can start now.' : `You can start in ${words}.`),
  noticeUnknown: 'You haven’t said your notice period yet.',
  payLabel: 'Pay',
  yourFloor: (figure: string) =>
    `Your walk-away figure: ${figure}. It is the lowest you’d take, not what you ask for: keep it to yourself.`,
  noFloor: 'You haven’t given a lowest figure.',
  theirRange: (range: string) => `The posting’s range: ${range}.`,
  noRange: 'The posting gives no range.',
  fromYourAnswer: 'From your answer',
  fromYourLimits: 'Your figure: from what you said you won’t accept',
  fromPosting: 'From the posting',
  notAnswered: 'Not answered yet'
})
// ───────── the pitch (#337)
export const PITCH_KIND = 'Your pitch'
export const PITCH_TITLE = '“Tell me about yourself”'
export const pitchFor = (role: string, company: string) => `“Tell me about yourself”, for ${role} at ${company}`
export const PITCH_CHECKS = 'What this pitch is held to'
export const PITCH_EMPTY = 'Nothing is left to say from your confirmed facts. Confirm a fact, or write your own.'
export const PITCH_GONE = 'The job this pitch was for is no longer saved.'
/** The pitch's rules, in words, each as it stands. */
export function pitchRule(rule: 'words' | 'facts' | 'edit', n: number, problem?: string): string {
  if (rule === 'words') return `At most 120 words. This is ${n}.`
  if (rule === 'facts') return 'Every sentence about you rests on a fact you confirmed.'
  return PITCH_EDIT_WORDS[problem ?? ''] ?? 'A sentence you wrote says more than your facts.'
}
const PITCH_EDIT_WORDS: Record<string, string> = {
  'over-limit': 'Your edit is over 120 words.',
  years: 'Your edit gives a total of years your facts don’t give.',
  'not-own': 'A sentence in your edit says what a team did, not you.',
  filler: 'Your edit uses a stock phrase instead of what you did.',
  'claims-target-job': 'Your edit gives you the job’s title as if you held it.'
}
/** The words the guided engine and Claude say before a pitch. */
export const PITCH_INTRO =
  'Here is a short answer to “Tell me about yourself”, from the facts you confirmed. Add one line of your own on why this job, then say it out loud once or twice and make it yours.'
export const PITCH_TEMPLATE_NOTE = 'CareerOS wrote this from your confirmed facts.'
export const PITCH_NONE =
  'A pitch rests on facts you confirmed, and none is confirmed yet. Confirm a few in Profile, then ask me again.'
export const restsOnUnconfirmed = (labels: string[]) =>
  `A sentence here rests on ${labels.map((l) => `“${l}”`).join(' and ')}, which you haven’t confirmed.`
export const CONFIRM_THE_FACT = 'Confirm the fact'
export const LEAVE_IT_OUT = 'Leave it out'
export const confirmTheFact = (label: string) => `Confirm the fact: ${label}`
export const leaveItOut = (label: string) => `Leave out the sentence that rests on ${label}`
export const ASK_APPLIED = 'When did you apply?'
export const APPLIED_LABEL = 'The day you applied'
export const USE_THIS_DAY = 'Use this day'
export const ASK_NEW_THING = 'One new, true thing to add'
export const NEW_THING_HINT =
  'Your own words: something since you applied that bears on what the job asks, such as a result, or your answer to one of its must-haves.'
export const NEW_THING_LABEL = 'The new thing, in your words'
/** A counter's one ask (#360): the person's own words, never a figure CareerOS suggests. */
export const ASK_COUNTER = 'What you’d like to ask for'
export const COUNTER_HINT =
  'One thing, in your own words, such as a higher base or a later start date. If you name a figure, use the offer’s figures, what you need, or the posting’s range. A reason from your work is enough.'
export const COUNTER_LABEL = 'Your ask, in your words'
export const ADD_IT = 'Add it'

// The draft's fixed words
export const HI = 'Hi '
export const FILL_FIRST_NAME = 'first name'
export const FILL_YOUR_NAME = 'your name'
export const FILL_JOB_LINK = 'the job link or requisition ID'
export const THANKS = 'Thanks,'
export const whoAsk = (role: string, company: string) =>
  `I’m looking at a ${role} role at ${company}. Do you know anyone who works there?`
export const WHO_NO = 'A name is all I’m after, and it’s fine if nobody comes to mind.'
export const schoolAsk = (role: string, company: string) =>
  `I’m looking at ${role} roles at ${company}. Do you know any alumni who work there?`
export const referralApplying = (role: string, company: string) => `I’m applying for the ${role} role at ${company}: `
export const REFERRAL_ASK = 'Would you be willing to refer me for it?'
/** What a referrer needs to hand on: the resume and the posting (#446). */
export const REFERRAL_RESUME = 'I can send my resume, and the posting is linked above.'
export const SUMMARY_LEAD = 'A summary you can forward: '
export const SUMMARY_ROLE = 'I’m '
/** After the referral ask, for someone changing fields: where they are going, in their own words (#468). */
export const movingInto = (wants: string) => `I’m moving into ${wants.replace(/[.]+$/, '')}.`
/** The referral's fit line (#446): a confirmed skill the job's core requirements name. */
export const fitLine = (skill: string) => `The role asks for ${skill}, which I have.`
/** Years of experience, counted by code, are capped at "more than 15", which is true and keeps an age signal out (#436). */
export const YEARS_CAP = 15
export const withYears = (n: number, months = n * 12) => {
  // Within three months of the next whole year, "almost" is truer than the year below it (#471: "4 years" for
  // 4 years 11 months read as under a 5-year bar). Never rounded up.
  const almost = n < YEARS_CAP && months % 12 >= 9
  const years = almost
    ? `almost ${n + 1} years`
    : n > YEARS_CAP
      ? `more than ${YEARS_CAP} years`
      : n === 1
        ? '1 year'
        : `${n} years`
  return `, with ${years} of experience.`
}
export const REFERRAL_NO = 'If now isn’t a good time, that’s completely fine.'
export const infoWhy = (role: string, company: string) =>
  `I’m looking at ${role} roles and would like to understand the work better from someone at ${company}.`
export const INFO_ASK = 'Would you have 20 minutes some time to tell me what your work on the team is like day to day?'
export const INFO_NO = 'If you’re busy, that’s completely fine.'
export const followApplied = (role: string, company: string) => `I applied for the ${role} role at ${company} on `
export const STILL_KEEN = '. I’m still keen on it.'
export const FOLLOW_MORE = 'Since I applied: '
/** One specific ask, never a vague offer to send more (#446, #348: readers wanted something to answer). */
export const FOLLOW_ASK = 'Is there an update on timing, or a good time for a short call?'
/** A note about the search (#475), to a search firm, a recruiter or someone the person knows: peer to peer. */
export const SEARCH_OPEN = 'I’m looking for my next role: '
export const FILL_WANTS = 'the kind of role you want next'
export const SEARCH_ASK_FIRM =
  'If you’re working on a search where I could fit, now or later, would you have time for a conversation?'
export const SEARCH_ASK_PERSON =
  'Would you have time for a conversation about my search in the next few weeks? I’d value your view, and any introductions you think would help.'
// Replies to an offer (#360, docs/specs/offers.md): saying yes as it is, questions first, or one ask. The person sends
// them; CareerOS never does.
export const offerThanks = (role: string, company: string) =>
  role.trim()
    ? `Thank you for the offer of the ${role} role at ${company}.`
    : `Thank you for the offer to join ${company}.`
export const ACCEPT_YES = ' I’m happy to accept it as it stands.'
export const ACCEPT_NEXT = 'Please let me know what you need from me next.'
export const QUESTIONS_LEAD = ' Before I decide, I have a few questions:'
/** The questions a reply asks, chosen by code from what the offer leaves out. */
export const OFFER_QUESTIONS = {
  writing: 'Could you send the full offer in writing, with the benefits it includes?',
  vesting: 'How does the equity vest, and is there a cliff?',
  targetBonus: 'What decides the target bonus, and when is it paid?',
  start: 'What start date do you have in mind?',
  deadline: 'When would you like my answer by?'
} as const
export const COUNTER_LEAD = ' Before I decide, I’d like to ask about one thing.'
export const COUNTER_BRING = 'Something I’d bring to the role: '
export const COUNTER_OPEN = 'If that isn’t possible, I understand, and I’m glad to talk it through.'

// The draft rules, as the card lists them
export const ruleWords = (n: number, max: number) => `${n} of ${max} words`
export const tooManyWords = (n: number, max: number) => `${n} of ${max} words: cut it to ${max} or fewer`
export const NAMES_COMPANY_ROLE = 'Names the company and the kind of role'
export const NO_COMPANY_ROLE = 'Doesn’t name the company and the kind of role'
export const ONLY_A_NAME = 'Asks only for a name'
export const MORE_THAN_A_NAME = 'Asks for more than a name'
export const NO_FACTS_USED = 'Uses no facts about your work, so there’s nothing to confirm'
export const HAS_LINK = 'Has the job link or requisition ID'
export const NO_LINK_YET = 'Needs the job link or requisition ID: add it with Edit'
export const forwardable = (first: string) => `A two-line summary ${first} can forward as it is`
export const NO_SUMMARY = 'The summary to forward is missing'
export const ONE_ASK = 'One clear ask, and an easy way to say no'
export const NO_CLEAR_ASK = 'Needs one clear ask and an easy way to say no'
export const ABOUT_THEIR_WORK = 'Asks about their work or team, never for a job or a referral'
export const ASKS_FOR_JOB = 'Asks for a job or a referral, or asks nothing about their work'
export const NAMES_ROLE_DATE = 'Names the role and when you applied'
export const NEEDS_ROLE_DATE = 'Needs the role and when you applied'
export const ONE_NEW_THING = 'Adds one new, true thing'
export const NEEDS_NEW_THING = 'Needs one new, true thing'
export const SAYS_WANTS = 'Says what you’re looking for'
export const NEEDS_WANTS = 'Needs what you’re looking for: add it with Edit'
export const ASKS_CONVERSATION = 'Asks for a conversation, and makes it easy to say no'
export const NEEDS_CONVERSATION = 'Needs to ask for a conversation, with an easy way to say no'
export const CONFIRMED_ONLY = 'Confirmed facts only'
export const SAYS_ASK = 'Makes one ask, in your words'
export const NEEDS_ASK = 'Needs your ask, in your own words'
export const ASKS_QUESTIONS = 'Asks questions, and asks for nothing yet'
export const NEEDS_QUESTION = 'Needs at least one question'
export const ACCEPTS_AS_IS = 'Accepts the offer as it stands'
export const NEEDS_ACCEPT = 'Doesn’t say you accept: add it with Edit'
export const YOU_SEND_IT = 'You send it yourself: CareerOS never sends anything'
export const waitsOnYou = (n: number) =>
  `Confirmed facts only: ${n === 1 ? '1 sentence waits' : `${n} sentences wait`} on you`
export const NO_FILLER = 'No filler phrases'
export const HAS_FILLER = 'Has a filler phrase that reads as written by a machine'
export const leftOutDraft = (n: number) =>
  n === 1 ? 'Part of this was left out. See why.' : `${n} sentences were left out. See why.`
export const EDIT_HOLDS = 'Your edit adds nothing your facts don’t show'
/** Why the person's edit doesn't hold against the facts the draft rests on. */
export const EDIT_FAILS: Partial<Record<EditProblem, string>> = {
  'claims-target-job': 'Your edit gives you the title of the job you’re applying for, at that company',
  'number-not-in-records': 'Your edit has a figure that isn’t in the facts this draft rests on',
  'term-not-in-records': 'Your edit has a name or title that isn’t in the facts this draft rests on',
  'not-held': 'Your edit says a credential is held, and you haven’t marked it active'
}
export const EDIT_FAILS_OTHER = 'Your edit says something the facts this draft rests on don’t show'

// The Contact card
export const CONTACT_KIND = 'Contact, from your words'
export const CONTACT_SAVED_KIND = 'Contact'
export const contactTitle = (name: string, company: string) => `${name} · ${company}`
export const CONTACT_FIELDS = 'About this contact'
export const ROLE_LABEL = 'Role'
export const HOW_LABEL = 'How you know them'
export const NAME_LABEL = 'Name'
export const COMPANY_LABEL = 'Company'
export const ONLY_YOURS = 'CareerOS saves only contacts you add, and never sends them to Claude.'
export const ADD_CONTACT = 'Add contact'
export const SAVE_CONTACT = 'Save'
export const CONTACT_DISMISSED = 'Dismissed. Nothing was saved.'
export const CONTACT_GONE = 'This contact is no longer saved.'
export const contactRemoved = (name: string) => `Removed ${name} from your contacts.`
export const removeContact = (name: string) => `Remove ${name} from your contacts`
export const editContact = (name: string) => `Edit ${name}`
export const undoContact = (name: string) => `Undo: put back ${name}`
export const CONTACT_NEEDS = 'A contact needs a name and a company.'
export const TOO_MANY_CONTACTS = 'You have 500 contacts, the most CareerOS keeps. Remove one to add another.'
export const contactFromWords = (name: string, company: string) =>
  `You mentioned ${name} at ${company}. Want to save them as a contact? I only save people you tell me about.`
export const contactSaved = (name: string) => `${name} is saved as a contact.`
export const contactKnown = (name: string, company: string) => `${name} at ${company} is already one of your contacts.`
export const draftForContact = (first: string) => `Draft a referral ask to ${first}`

// Things a reader may ask about
export const FLAGS_KIND = 'Things a reader may ask about'
export const flagsTitle = (n: number) =>
  n === 1 ? '1 thing a reader may ask about' : `${n} things a reader may ask about`
export const NO_FLAGS_TITLE = 'Nothing in your dates stands out'
export const NO_FLAGS =
  'No job under a year, no overlapping dates and no gap over six months, from the dates in your facts.'
export const FLAGS_HOW =
  'Found by CareerOS from the dates and titles in your facts. You don’t have to explain any of them, but a sentence ready in your own words helps in a screen.'
export const FLAGS_LABEL = 'Things a reader may ask about'
export const FLAGS_INTRO =
  'Here is what a recruiter may notice in your dates. Any explanation is yours to write; I never supply the reason.'
const months = (n: number) => (n === 1 ? '1 month' : `${n} months`)
export const flagShort = (role: string, n: number) => `A job held under a year: ${role}, ${months(n)}.`
export const flagOverlap = (a: string, b: string, n: number) => `Overlapping dates: ${a} and ${b}, by ${months(n)}.`
export const flagGap = (a: string, b: string, n: number) => `A break of ${months(n)} between ${a} and ${b}.`
export const flagSince = (a: string, n: number) => `A break of ${months(n)} since ${a} ended.`
export const roleAt = (title: string, organization: string) => `${title} at ${organization}`
export const FLAG_KINDS = { short: 'Short job', overlap: 'Overlap', gap: 'Gap', break: 'Career break' } as const
export const EXPLAIN = 'Explain it in my own words'
export const explainFlag = (flag: string) => `Explain it in my own words: ${flag}`
export const EXPLAIN_LABEL = 'Your explanation, in your own words'
export const EXPLAIN_HINT = 'The coach never writes this for you. A sentence or two is enough.'
export const yourWordsOn = (text: string) => `In your words: ${text}`
export const editNote = (flag: string) => `Edit your explanation: ${flag}`
export const ADD_BREAK = 'Add a career break'
export const addBreakFor = (flag: string) => `Add a career break on Profile: ${flag}`
// A gap the person recorded as a career break: its label and dates, never its private reason.
export const FLAG_BREAK_LABELS = {
  personal: 'Personal reasons',
  caring: 'Caring for someone',
  health: 'Health',
  study: 'Study',
  relocation: 'Relocation',
  other: 'Other'
} as const
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthWords = (d: string) => {
  const x = /^(\d{4})-(\d{2})$/.exec(d.trim())
  if (x && Number(x[2]) >= 1 && Number(x[2]) <= 12) return `${MON[Number(x[2]) - 1]} ${x[1]}`
  return /^(?:present|current|now)$/i.test(d.trim()) ? 'now' : d.trim()
}
export const flagBreak = (label: string, start: string, end?: string) =>
  end
    ? `A career break (${label}), ${monthWords(start)} to ${monthWords(end)}.`
    : `A career break (${label}), since ${monthWords(start)}.`
export const NO_ROLES_FOR_FLAGS = 'These come from the dates of your roles, and your facts have no dated roles yet.'

// ───────── deleting a conversation (PRD 6.7)
export const CONVERSATION_OPTIONS = 'Conversation options'
export const optionsFor = (title: string) => `Options for ${title}`
export const DELETE_CONVERSATION = 'Delete conversation'
export const conversationDeleted = (title: string) => `Deleted “${title}”. ${KEPT}`
export const DELETE_CONVERSATION_FAILED = "The conversation wasn't deleted. Check your connection and try again."
export const UNDO_DELETE_FAILED = "The conversation couldn't be put back. Check your connection and try again."

// The Credential card (PRD 6.5): a licence, certification, clearance or degree recognition, drawn live from its record
export const ADD_CREDENTIAL_HOW =
  'Add a licence, certification, clearance or degree recognition. Write its name exactly as it reads, such as “RN”, not “Registered Nurse”.'
export const CREDENTIAL_KIND = 'Credential'
export const ADD_CREDENTIAL_KIND = 'Add a credential'
export const CREDENTIAL_FIELDS = 'The credential'
export const CREDENTIAL_NAME = 'Name, exactly as written'
export const CREDENTIAL_TYPE = 'Type'
export const CREDENTIAL_ISSUER = 'Issuer'
export const CREDENTIAL_REGION = 'Where it holds (state, province or country)'
export const CREDENTIAL_STATUS = 'Status'
export const STATUS_YOURS = 'Only you set this. A credential in progress is never shown as held.'
export const SAVE_CREDENTIAL = 'Save credential'
export const CREDENTIAL_NEEDS_NAME = 'Add its name first, as it reads on the credential.'
export const CREDENTIAL_DISMISSED = 'No credential added. You can add one any time on Profile.'
export const CREDENTIAL_GONE = 'This credential isn’t in your profile any more.'
export const credentialSaved = (name: string) => `${name} is in your profile now.`
export const credentialRemoved = (name: string) => `${name} is removed from your profile.`
export const removeCredential = (name: string) => `Remove ${name}`
export const undoCredential = (name: string) => `Undo removing ${name}`
// The Career break card (PRD 6.5): dates and a label, drawn live from the break. The note is the person's alone.
export const ADD_BREAK_HOW = 'Add the dates and a label. A note is optional, and stays private.'
export const BREAK_KIND = 'Career break'
export const ADD_BREAK_KIND = 'Add a career break'
export const BREAK_FIELDS = 'The career break'
export const BREAK_START = 'From (YYYY-MM)'
export const BREAK_END = 'To (YYYY-MM)'
export const BREAK_ONGOING = 'I’m still on it'
export const BREAK_LABEL = 'Label'
export const BREAK_NOTE = 'Private note (optional)'
export const BREAK_NOTE_HINT =
  'It isn’t sent to Claude or put in a resume or a draft. It is kept in your account and in any backup you export.'
export const SAVE_BREAK = 'Save career break'
export const BREAK_START_BAD = 'Write the start as YYYY or YYYY-MM.'
export const BREAK_END_BAD = 'Write the end as YYYY or YYYY-MM, not before the start.'
export const BREAK_DISMISSED = 'No career break added. You can add one any time on Profile.'
export const BREAK_GONE = 'This career break isn’t in your profile any more.'
export const BREAK_SAVED = 'Your career break is saved. Any note stays private.'

// ───────── routes back in, for returners (#339, PRD 9.7, D6). Fixed words per country: no programme, employer or
// figure is named. Somewhere the routes aren't written for, neutral words that say help is limited.
export type RouteId = 'returnship' | 'refresher' | 'contract' | 'part-time'
export const ROUTE_IDS: RouteId[] = ['returnship', 'refresher', 'contract', 'part-time']
export const ROUTES_KIND = 'Ways back in'
export const ROUTES_TITLE = 'Routes people take after a break'
export const ROUTES_INTRO =
  'After a break, a full-time role isn’t the only way back. Here are the routes people take, with what each means.'
export const WHAT_DOES_IT_MEAN = 'What does this mean?'
export const ROUTES_LIMITED =
  'These are general. I know less about how they work where you are searching, so check what is common there.'
interface RouteWords {
  name: string
  short: string
  what: string
}
const ROUTES_GENERAL: Record<RouteId, RouteWords> = {
  returnship: {
    name: 'A return-to-work programme',
    short: 'A paid placement for people coming back after a break.',
    what: 'Some employers run paid placements of a few months for people returning after a break, with training and support. Some lead to a permanent role. They are often for particular fields, so not finding one in yours says nothing about you. Search for “return to work programme” with your field.'
  },
  refresher: {
    name: 'A refresher course or credential update',
    short: 'Bring a skill or a licence up to date first.',
    what: 'A short course, or renewing a licence or certificate, can bring your field’s tools and rules up to date and gives you something recent to name. Many professions have no such rules. If yours needs registration or a licence, its professional body’s return-to-practice rules say what you need before you work again.'
  },
  contract: {
    name: 'Contract or temporary work',
    short: 'A fixed-term role, often through an agency.',
    what: 'A role for a set time or project, often found through a staffing agency. It adds recent work to your resume and can lead to a permanent offer.'
  },
  'part-time': {
    name: 'Part-time work',
    short: 'Fewer hours, to build back up at your pace.',
    what: 'A role with fewer hours a week. It can fit around other commitments while you build back up at your pace.'
  }
}
export const ROUTE_WORDS: Record<Searching, Record<RouteId, RouteWords>> = {
  us: {
    ...ROUTES_GENERAL,
    returnship: {
      name: 'A returnship',
      short: 'A paid placement for people coming back after a break.',
      what: 'A returnship is a paid placement of a few months for people returning after a break, with training and support. Some lead to a full-time offer. They are often for particular fields, so not finding one in yours says nothing about you. Search for “returnship” with your field.'
    }
  },
  uk: {
    ...ROUTES_GENERAL,
    returnship: {
      name: 'A returner programme',
      short: 'A paid placement for people coming back after a break.',
      what: 'A returner programme is a paid placement of a few months for people coming back after a career break, with training and support. Some lead to a permanent role. They are often for particular fields, so not finding one in yours says nothing about you. Search for “returner programme” with your field.'
    },
    refresher: {
      ...ROUTES_GENERAL.refresher,
      what: 'A short course, or renewing a registration or certificate, can bring your field’s tools and rules up to date and gives you something recent to put on your CV. If your job needs registration, check your professional body’s return-to-practice rules first. Nurses and midwives, for example, come back through the NMC’s return to practice route, not a returner programme.'
    },
    contract: {
      ...ROUTES_GENERAL.contract,
      what: 'A role for a set time or project, often through a recruitment agency. It adds recent work to your CV and can lead to a permanent offer.'
    }
  },
  canada: {
    ...ROUTES_GENERAL,
    returnship: {
      name: 'A returnship or return-to-work programme',
      short: 'A paid placement for people coming back after a break.',
      what: 'Some employers run paid placements of a few months for people returning after a break, with training and support. Some lead to a permanent role. They are often for particular fields, so not finding one in yours says nothing about you. Search for “returnship” or “return to work program” with your field.'
    }
  },
  india: ROUTES_GENERAL,
  australia: ROUTES_GENERAL,
  elsewhere: ROUTES_GENERAL
}
/** Where the routes are written for; elsewhere they are general, and the card says help is limited. */
export const ROUTES_WRITTEN_FOR: Searching[] = ['us', 'uk', 'canada']
/** "How do I explain my break?" (#339): help to word the person's own explanation. The coach never gives the reason. */
export const EXPLAIN_BREAK_INTRO =
  'You don’t owe anyone the details. A short, calm line is enough, and the reason is yours to give or not. Here is a shape you can fill in:'
export const EXPLAIN_BREAK_SHAPE =
  '“I took time away from [when] to [when]. I’m now ready to [what you want next].” If you want to say more, add “It was for [as much as you want to share]”, or “During that time I [anything you’d like to mention]”. Both are optional.'
export const EXPLAIN_BREAK_AFTER =
  'Many people say it once, then move on to what they can do now. If you add the break in your profile, its dates show on a resume; any note you write stays private.'
export const PRIVATE_NOTE = 'Private note'
export const breakWhen = (start: string, end?: string) =>
  end === 'present' ? `${start} to now` : end ? `${start} to ${end}` : `Since ${start}`
export const editBreak = (what: string) => `Edit the career break: ${what}`
export const removeBreak = (what: string) => `Remove the career break: ${what}`
export const undoBreak = (what: string) => `Undo removing the career break: ${what}`
export const breakRemoved = (what: string) => `Removed the career break: ${what}.`
/** The Fit read card's rows for licence and clearance must-haves, read against the credential's status. */
export const CREDENTIAL_CHECKS = 'Licences and clearances'

// Name aliases (PRD 6.5): the other spellings of one name, drawn live from its record
export { ADD_SPELLING, SPELLINGS_HINT, SPELLING_LABEL, otherSpellingsLabel, removeSpellingLabel } from '../messages'
export const OTHER_SPELLINGS = 'Other spellings'
/** Unique in Facts found: two roles at one company each have their own button. */
export const spellingsFor = (label: string) => `Other spellings for ${label}`
export const ALIASES_KIND = 'Other spellings'
export const ALIASES_HOW =
  'Add the other ways you write this name, such as a short form or a former name. Each one counts as this name when your words are checked, never as proof of a number.'
export const ALIASES_GONE = 'This fact isn’t in your profile any more.'
