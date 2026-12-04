// Every user-facing string the Coaches page shows.

export const COACHES = 'Coaches'
/** Until the Coaches page is built (PRD 2.5 section 6): what it will hold. */
export const COACHES_SOON = 'Your coaches will be listed here, with what each one does and when it runs.'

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
