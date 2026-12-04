import { MIN_CHARS } from '../ingest/pageText'
import type { DealBreaker } from '../domain/dealBreakers'
import type { Action } from '../domain/nextActions'
import type { Meeting, NextStep } from '../domain/nextStep'
import type { Block, DraftKind, FitResult, InteractionKind, Notice, Target, Verdict } from '../model/types'
import { CAPS } from '../runtime/limits'

// Copy that more than one feature shows. Copy used by one feature is in that feature's copy.ts.
// Layers below features/ cannot import from here, so they keep their own words:
//   ai/errors.ts            what each Claude error code means for the person
//   ingest/pageText.ts      page text too short or too long
//   domain/profile.ts       no profile yet, job not found
//   domain/eligibility.ts   the notes on a must-have the person answered or still has to
//   domain/labels.ts        the name of each kind of record
//   model/learning.ts       a learning plan's fixed steps, which the format 4 migration writes into paths
//   export/resumeModel.ts   resume section titles, and why a line can't be sent
//   ui/                     a few defaults in generic components (Untitled, Not set)
// The app frame (nav.ts, Shell.tsx, App.tsx) has its own few words too, and the words in
// scripts/build-artifact.mjs are shown only if app.js never runs.
/** Said before a batch starts (#302): one posting read and one fit read per job, each a Claude call at most. */
export const batchReads = (n: number) =>
  n === 1 ? 'This reads 1 job and its fit: 2 reads.' : `This reads ${n} jobs and their fit: ${n * 2} reads.`
/** The source that holds what the person typed themselves: on Profile, and in Learn's log (#531). */
export const TYPED_SOURCE = 'Typed by you'
export const SAVE_FAILED = "That didn't save. Check your connection and try again."
/** A save found that another window or device had changed the same thing first (model/errors.ts). */
export const CHANGED_ELSEWHERE = 'This changed in another window, so it was reloaded. Make your change again.'
/** What each split kind is called when CareerOS counts it (runtime/limits.ts, CAPS). */
export const KIND_WORDS: Record<keyof typeof CAPS, string> = {
  records: 'facts',
  sources: 'sources',
  targets: 'jobs',
  fitReads: 'fit reads',
  resumes: 'resumes'
}
const kindOf = (collection: string) => (collection in CAPS ? (collection as keyof typeof CAPS) : null)
/** A new item would pass the most CareerOS keeps of its kind (model/errors.ts, FullError). */
export const FULL = (collection: string): string => {
  const k = kindOf(collection)
  if (!k) return 'CareerOS is holding as much of this as it can. Remove some to add more.'
  return `You've saved ${CAPS[k].toLocaleString('en-US')} ${KIND_WORDS[k]}, the most CareerOS can keep. Remove old ${KIND_WORDS[k]} to add more.`
}
export const LINK_FAILED = "We couldn't read that page. Check the link and try again, or paste the page text here."
export const LOAD_FAILED = "CareerOS couldn't load your saved data. Check your connection."
export const TOO_MANY_ITEMS = 'CareerOS has more saved items than it can show at once. Export a backup and tell us.'
/** Wherever the Claude app's browser cannot be used: under link fields, after a read that could not open, and in Settings. */
export const BROWSER_UNAVAILABLE =
  'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
export const POSTING_TOO_SHORT = `We couldn't read a posting from that. Paste the whole job posting: it needs at least ${MIN_CHARS} characters.`
/** While Claude reads a resume, a link or a posting. */
export const READING = 'Claude is reading. This can take a minute.'
/** While Claude writes resume lines or LinkedIn wording. */
export const WRITING = 'Claude is writing. This can take a minute.'
/** The buttons on LoadFailed and SaveError. */
/**
 * Why Claude was unavailable or declined (#486), in Diagnostics and with the set-replies notice (#512). The platform's
 * code is kept as it is, so it can be reported.
 */
const REASON_WORDS: Record<string, string> = {
  'no-sample': 'this page has no access to Claude here',
  'no-chat': 'Claude here cannot write coach replies',
  'chat-off': 'coach replies are turned off in this version',
  not_granted: 'you haven’t allowed this page to use Claude',
  'signed-out': 'you’re not signed in to Claude'
}
export const reasonWords = (reason: string): string => REASON_WORDS[reason] ?? `Claude said ${reason}`
export const TRY_AGAIN = 'Try again'
export const DISMISS = 'Dismiss'
/** A line or record in the person's own words for a fact ("your words", see honesty/bridge.ts). */
export const YOUR_WORDS = 'Your words'
/** How a record's review state reads, wherever a line or an edit lists what it rests on. */
export const REVIEW_WORDS = { confirmed: 'Confirmed', unreviewed: 'Not confirmed yet', rejected: 'Rejected' } as const
/** The tag tone for each review state: marker only for not confirmed yet. */
export const REVIEW_TONE = { confirmed: 'new', unreviewed: 'marker', rejected: 'del' } as const
/** In a list of what a line or an edit rests on, for a record that has since been deleted. */
export const RECORD_GONE = 'A fact that is no longer in your profile'
/** Progress while a LinkedIn profile is read, from the profile screen and the LinkedIn reader. */
export const READING_LINKEDIN = 'Reading your LinkedIn profile…'
/** Said to screen readers when a step with Claude, a restore or a delete ends without finishing. The banner on screen says why. */
export const STEP_FAILED = "That didn't finish. The message on the screen says why."

/** A fit read's verdict and each requirement's result, on a job and in the sample. */
export const VERDICT_WORDS: Record<Verdict, string> = {
  apply: 'Apply',
  'apply-with-referral': 'Apply, with a referral',
  skip: 'Skip this one'
}
export const RESULT_LABELS: Record<FitResult, string> = {
  met: 'You have this',
  partly: 'Partly',
  transferable: 'Transferable',
  new: 'New to you'
}
/** Why the resume check left a line out, on a job's resume and in the sample. */
export const LEFT_REASONS = {
  term: (t?: string) =>
    t ? `"${t}" isn't in the facts this line rests on.` : "A name in it isn't in the facts this line rests on.",
  number: (t?: string) =>
    t ? `"${t}" isn't in the facts this line rests on.` : "A figure in it isn't in the facts this line rests on.",
  'posting-word': (t?: string) =>
    t
      ? `"${t}" is the job's word, and none of the facts this line rests on uses it.`
      : "It uses the job's wording, and none of the facts it rests on does.",
  held: (t?: string) =>
    `It says ${t ? `"${t}"` : 'a credential is held'}, and the credential it rests on isn't active.`,
  basis: () => "It doesn't rest on facts that belong in this part of the resume.",
  banned: () => 'It uses a word that says nothing your facts show.',
  'too-long': () => 'It was too long for one line.',
  'over-limit': () => 'There were already enough lines in this part.',
  repeat: () => 'It repeated another line.'
} as const

// ───────── the glossary (docs/design/SYSTEM.md §9, #310): what a card's terms mean, behind "What does this mean?"
export const WHAT_IT_MEANS = 'What does this mean?'
/** Each term once, as "Term: what it means". A card lists the ones it uses through GLOSSARY. */
const TERMS = {
  needsOk: 'Needs your OK: CareerOS read this fact from your resume or a page, and you haven’t confirmed it yet.',
  confirmed: 'Confirmed: you said it’s right. Only confirmed facts go into anything you send.',
  apply: 'Apply: your facts meet what the posting asks for.',
  referral: 'Apply with a referral: worth applying, and a contact at the company makes it likelier to be read.',
  skip: 'Skip: the posting asks for things your facts don’t show yet. It isn’t a verdict on you.',
  mustHave: 'Must-have: the posting says the job needs it. A fit read looks at these first.',
  niceToHave: 'Nice to have: the posting would like it, but the job doesn’t need it.',
  dealBreaker:
    'Deal-breaker: something like the place, the pay or a work permit that settles a job before anything else.',
  adjustments:
    'Yes, with adjustments: you can do it with some changes. It counts as yes for this job only, and you don’t need to say what they are.',
  sponsor:
    'Sponsorship: the employer supports your visa or work permit. CareerOS asks whether you’ll need it, and shows what the posting says.',
  related: 'Related work: you have nearby experience. Describe it in your own words.',
  weeks: 'Learnable in weeks: a course or a short project can close it.',
  inRole: 'Usually learned in a role: no course closes it. It comes from doing the job.',
  flagDates:
    'These come from the dates and titles in your facts: a job under a year, dates that overlap, or a break over six months.',
  flagAsk: 'A recruiter may ask about them. A sentence ready in your own words helps.',
  yourWords: 'Your words: how you say a fact for your new field. CareerOS checks it stays true to the fact.',
  suggestion:
    'Suggestion: a word the new field often uses, from a fixed word list. It changes the words, never what you did.',
  roles:
    'Roles that fit: role titles from your facts, matched from a fixed word list or taken from your own roles. Pick one to aim for, or none.',
  askedFor: 'Your jobs ask for these: a job’s latest fit read met one of its requirements with this skill.',
  notAsked: 'Not asked for yet: the skill is in your facts, but no fit read has met a requirement with it yet.',
  spellings:
    'Other spellings: a short form, a former name or another script for the same name. Each counts as the name when your words are checked.',
  careerBreak:
    'Career break: time away from work, with its dates and a label. You choose the label, and you don’t need to say why.',
  breakNote: 'Private note: for you only. It is never sent to Claude, and never put in a resume or a draft.',
  meanwhile: 'Meanwhile: one step on your search to take that week, so learning never stops the search.',
  firstWeek:
    'First-week plan: a few small steps for this week. None is urgent, and some tick themselves from what you add.',
  words: 'Word limit: a short note is more likely to be read. Each kind of draft has its own limit.',
  confirmedOnly: 'Confirmed facts only: a sentence about your work goes in only once you confirm the fact it rests on.',
  filler: 'No filler phrases: stock phrases that read as written by a machine are left out.',
  edit: 'Your edit: when you change the words, the checks run again on what you wrote.',
  companyRole: 'Names the company and the kind of role: so the reader knows what you are asking about.',
  onlyName: 'Asks only for a name: a small ask is easy to answer.',
  link: 'Job link or requisition ID: so your contact can find the exact job.',
  forward: 'Summary to forward: two lines your contact can pass on as they are.',
  oneAsk: 'One clear ask, and an easy way to say no: so it is easy to reply either way.',
  theirWork: 'Asks about their work: an informational chat is about their work, never a job or a referral.',
  roleDate: 'Names the role and when you applied: so they can find your application.',
  newThing: 'One new, true thing: something since you applied, or something the application didn’t show.',
  how: 'How you know them: in your own words, such as “we worked together at Acme”.',
  note: 'Private note: for you only. It is never sent to Claude, and never put in a draft.'
} as const
type CardType = Extract<Block, { kind: 'card' }>['card']['type']
/**
 * The terms each card type explains (PRD appendix E). A card shows "What does this mean?" when its type, or a variant
 * such as a draft's kind, has an entry here; a type with no entry shows none. A new card type adds its line here.
 */
export const GLOSSARY: Partial<Record<CardType | `draft:${DraftKind}`, readonly string[]>> = {
  facts: [TERMS.needsOk, TERMS.confirmed],
  job: [TERMS.mustHave, TERMS.niceToHave],
  question: [TERMS.dealBreaker, TERMS.adjustments, TERMS.sponsor],
  questions: [TERMS.dealBreaker, TERMS.adjustments, TERMS.sponsor],
  'work-questions': [TERMS.dealBreaker, TERMS.sponsor],
  fit: [TERMS.apply, TERMS.referral, TERMS.skip],
  batch: [TERMS.apply, TERMS.referral, TERMS.skip],
  shortlist: [TERMS.apply, TERMS.referral, TERMS.skip, TERMS.dealBreaker],
  gaps: [TERMS.related, TERMS.weeks, TERMS.inRole],
  bridge: [TERMS.yourWords, TERMS.suggestion],
  'bridge-offer': [TERMS.yourWords],
  roles: [TERMS.roles],
  'skill-map': [TERMS.askedFor, TERMS.notAsked, TERMS.weeks],
  aliases: [TERMS.spellings],
  'career-break': [TERMS.careerBreak, TERMS.breakNote],
  plan: [TERMS.meanwhile],
  'first-week': [TERMS.firstWeek],
  draft: [TERMS.words, TERMS.confirmedOnly, TERMS.filler, TERMS.edit],
  'draft:who': [TERMS.companyRole, TERMS.onlyName],
  'draft:referral': [TERMS.link, TERMS.forward, TERMS.oneAsk],
  'draft:informational': [TERMS.theirWork],
  'draft:follow-up': [TERMS.roleDate, TERMS.newThing],
  'draft:school': [TERMS.companyRole, TERMS.onlyName],
  contact: [TERMS.how, TERMS.note],
  flags: [TERMS.flagDates, TERMS.flagAsk]
}
export type GlossaryKey = keyof typeof GLOSSARY

// ───────── deal-breakers (PRD 9.9): the same words in the conversation's Fit read card and on the job screen
export const DEAL_BREAKERS = 'Deal-breakers, checked first'
export const CHECK_NAMES = {
  work: 'Work authorisation',
  sponsor: 'Sponsorship',
  place: 'Location and office days',
  pay: 'Pay'
} as const
export const MET = 'Met'
export const NOT_MET = 'Not met'
/** A credential's status and type, as the person sets them (PRD 6.5): on Profile, the Credential card and fit reads. */
export const STATUS_WORD = {
  active: 'Active',
  'in-progress': 'In progress',
  lapsed: 'Lapsed',
  expired: 'Expired',
  eligible: 'Eligible, not read in',
  applied: 'Applied',
  assessed: 'Assessed as equivalent'
} as const
export const STATUS_NOT_SET = 'Status not set'
export const TYPE_WORD = {
  licence: 'Licence',
  certification: 'Certification',
  clearance: 'Clearance',
  recognition: 'Degree recognition'
} as const
export const NOT_ANSWERED = 'Not answered yet'
const ANSWER_NOTES = {
  yes: 'you said yes',
  no: 'you said no',
  'with-adjustments': 'you said yes, with adjustments, for this job',
  'with-sponsorship': 'you said yes, if they sponsor you',
  'not-sure': 'you said not sure'
} as const
const SPONSOR_RULED_OUT = 'the posting rules out sponsorship'
/** What the posting says about sponsorship (PRD 9.9), always beside its own words. */
export const SPONSOR_SAYS = {
  sponsors: 'Sponsors',
  'no-sponsor': 'Doesn’t sponsor',
  unknown: 'The posting doesn’t say'
} as const
const SPONSOR_NOTES = { yes: 'you need sponsorship', no: 'you don’t need sponsorship' } as const
const aboveFloor = (floor: string) => `at or above your lowest figure of ${floor}`
const belowFloor = (floor: string) => `below your lowest figure of ${floor}`
/** Under every Skip, wherever it is shown (PRD principle 5). */
export const SKIP_LINE =
  "A skip means this posting asks for things your facts don't show yet. It isn't a verdict on you."
export const CAN_YOU_MEET = 'Can you meet this?'
/** A notice period the person gave before 2.5 (model/types.ts Prefs), as screen prep shows it. */
export const NOTICE_WORDS: Record<Notice, string> = {
  now: 'Can start now',
  '2-weeks': '2 weeks',
  '1-month': '1 month',
  '2-months': '2 months',
  '3-months-plus': '3 months or more'
}
export const ANSWER_WORDS = {
  yes: 'Yes',
  no: 'No',
  'with-adjustments': 'Yes, with adjustments',
  'with-sponsorship': 'Yes, if they sponsor you',
  'not-sure': 'Not sure'
} as const
/** Before a role's own lines, when it is listed under an employer (#433). */
export const FROM_YOUR_RESUME = 'From your resume:'
/** The employer line a role sits under, kept apart from the role's own lines (#433). */
export const listedUnder = (line: string) => `Listed under “${line}”`
// The work and pay questions' words (PRD v2.1 sections 9.5 and 9.9): CareerOS 2.5 is for the US only (PRD v2.5 D2).
/** The work question: it asks about authorization, never citizenship. */
export const WORK_QUESTION = 'Are you authorized to work in the US?'
/** Under the work question: it asks about the right to work, not citizenship; sponsorship is its own question. */
export const WORK_HELP =
  'This asks whether you can work there, as a citizen, a permanent resident or with a work permit. You don’t need to say which. Sponsorship is a separate question.'
/** Under a pay question: the period and what the figure includes. */
export const PAY_HELP =
  'Check whether the figure is a yearly salary or an hourly rate, before tax, in US dollars, and whether it includes bonus or benefits.'
/** A pay range and the person's lowest figure in different currencies are never converted or compared (#340). */
export const PAY_CURRENCIES_DIFFER =
  'Your lowest figure and the posting’s range are in different currencies, so I haven’t compared them. Set your lowest figure in the job’s currency, or answer it yourself.'
/** Under the sponsorship question (#430): what sponsoring means, including a need that comes later. */
export const SPONSOR_HELP =
  'Sponsoring means the employer applies for or renews a visa so you can work for them. Say yes if you need it now or will later, for example when a student or other temporary permit ends.'
/** The answers a deal-breaker or must-have question offers (PRD 9.7); sponsorship is Yes or No. */
export const CHOICES: ('yes' | 'with-adjustments' | 'no')[] = ['yes', 'with-adjustments', 'no']
export const SPONSOR_CHOICES: ('yes' | 'no')[] = ['yes', 'no']
/** What "Is your experience usually accepted in its place?" about a degree offers (PRD 9.7). */
export const DEGREE_CHOICES: ('yes' | 'no' | 'not-sure')[] = ['yes', 'no', 'not-sure']
/** A degree gap the person said their experience is accepted in place of, for that job. */
export const DEGREE_ACCEPTED = 'You said your experience is accepted in its place.'
/** A years gap in a field, counted from the roles the person picked for that job. */
export const yearsFromPicked = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}, from the roles you picked.`
/** "Yes, with adjustments" is kept for one job only; the coach never asks what the adjustment is. */
export const ADJUSTMENTS_NOTE =
  'Yes, with adjustments, counts as yes for this job only. You don’t need to say what they are.'
/** A Skip the employer causes names the cause instead of the skip line (PRD principle 5). */
export const EMPLOYER_SKIP = 'This employer says it won’t sponsor. That isn’t about you.'
/** Later Skips in a conversation or batch fold the skip line into this (PRD principle 5). */
export const WHY_SKIPS = 'Why skips aren’t about you'
export const DEAL_BREAKER_KEPT =
  'Your answer carries over to other jobs that ask the same, and never goes on your resume.'

/** What a deal-breaker row says beside its name: the job's words and how code settled it. */
export function dealBreakerNote(d: DealBreaker): string {
  if (d.check === 'sponsor')
    return [SPONSOR_SAYS[d.says], d.answer === 'yes' || d.answer === 'no' ? SPONSOR_NOTES[d.answer] : null]
      .filter(Boolean)
      .join(' · ')
  const how =
    d.check === 'pay' && d.floor
      ? d.state === 'met'
        ? aboveFloor(d.floor)
        : belowFloor(d.floor)
      : d.answer
        ? d.answer === 'with-sponsorship' && d.state === 'not-met'
          ? `${ANSWER_NOTES[d.answer]}, and ${SPONSOR_RULED_OUT}`
          : ANSWER_NOTES[d.answer]
        : null
  return how ? `${d.asked} · ${how}` : d.asked
}

/** The words a failed deal-breaker is named by. */
export const failedWhat = (d: DealBreaker) =>
  d.check === 'pay' ? `${CHECK_NAMES.pay}, ${d.asked}` : d.check === 'sponsor' ? 'sponsorship' : d.asked
/** True when the employer, not the person, caused the Skip: the posting rules out the sponsorship they need. */
export const employerCaused = (d: DealBreaker | undefined) =>
  !!d &&
  ((d.check === 'sponsor' && d.state === 'not-met') || (d.check === 'work' && d.state === 'not-met' && !d.answer))
/** The reason under a Skip from a failed deal-breaker. */
export const dealBreakerReason = (d: DealBreaker) =>
  employerCaused(d) ? EMPLOYER_SKIP : `A deal-breaker isn’t met: ${failedWhat(d)}.`

/** The question an unknown deal-breaker asks, and whether "With sponsorship" is a fair answer. */
export function dealBreakerQuestion(
  d: DealBreaker,
  company: string
): { title: string; sub?: string; help?: string; ask: string; sponsor: boolean } {
  switch (d.check) {
    case 'work':
      return {
        title: WORK_QUESTION,
        sub: `${company} asks: ${d.asked}`,
        help: WORK_HELP,
        ask: WORK_QUESTION,
        sponsor: false
      }
    case 'sponsor':
      return {
        title: d.asked,
        sub: d.quote ? `${SPONSOR_SAYS[d.says]}: “${d.quote}”` : SPONSOR_SAYS[d.says],
        ask: d.asked,
        sponsor: false
      }
    case 'place':
      return { title: `${company} lists this: ${d.asked}`, ask: 'Can you work there, on those terms?', sponsor: false }
    case 'pay':
      return {
        title: `${company} pays ${d.asked}`,
        ...(d.currencies === 'differ' ? { sub: PAY_CURRENCIES_DIFFER } : {}),
        help: PAY_HELP,
        ask: 'Is that at or above the lowest pay you’d take?',
        sponsor: false
      }
  }
}
/** The support lines (PRD 9.6): fixed words, never Claude's. On the wellbeing card in a conversation and in Settings. */
export const SUPPORT_TITLE = 'You can talk to someone now'
/**
 * The emergency line, then the US crisis line (PRD v2.5 Appendix A). Re-check before each release. Checked 2026-11-29
 * against 988lifeline.org (call or text 988, 24/7) (#309).
 */
export const SUPPORT_LINES = [
  'In danger right now? Call 911.',
  'In the US, call or text 988, the Suicide and Crisis Lifeline, at any hour.'
]
/** The phrase lists that bring up these lines are English only (PRD 9.6). */
export const ENGLISH_PHRASES =
  'CareerOS notices words of crisis or distress only in English. The lines are here whenever you need them.'
/** The private note on a contact (PRD 11.1, decision C), the same words in a conversation and on Profile. */
export const PRIVATE_NOTE = 'Private note'
export const NEVER_TO_CLAUDE = 'Never sent to Claude, and never put in a draft.'
/** Why CareerOS and not a general chat (PRD 4.1), said in one line on the first screen and in the coach's info. */
export const WHY_CAREEROS =
  'Unlike a general chat, CareerOS shows where each fact came from, checks what it says against them, says plainly when to skip, and keeps your jobs and plans in one place.'
/**
 * Updating stored data to this version at start (PRD 11.4, #281): App.tsx shows the progress and the failure, Shell
 * the notice after it, and Settings the download of the backup taken before it.
 */
export const UPDATING = 'Updating your data…'
export const updatingProgress = (done: number, total: number) => `Updating… ${done} of ${total}`
export const UPDATING_STARTED = 'Updating your data. This can take a while.'
export const UPDATE_DONE = 'Your data is updated.'
export const UPDATE_FAILED =
  "CareerOS couldn't finish updating your data. Nothing was lost. Check your connection and try again."
export const UPDATED =
  'We backed up your data, then updated it for this version. The backup is kept in your account, under Settings > Your data.'
export const DOWNLOAD_PRE_UPDATE = 'Download the backup from before the update'
/** The one-time note after the format 4 migration for someone who had chosen another country (PRD v2.5 11.2, #510). */
export const US_NOTE_TITLE = 'CareerOS now focuses on tech jobs in the US. Your data is kept.'
export const US_NOTE =
  'Your facts, jobs, contacts and plans are all here. Advice on work permits, pay and support now follows US rules.'
export const GOT_IT = 'OK'
/** After weeks away (PRD 6.7, #215): no overdue list, one way back in. */
export const WELCOME_BACK = 'Welcome back.'
export const PICK_UP = 'Pick up where you left off?'
export const NOT_NOW = 'Not now'
/** The keyboard map (PRD 12.1, #215), the same in a conversation and in Settings. Alt is Option on a Mac. */
export const KEYMAP_TITLE = 'Keyboard shortcuts'
export const KEYMAP_CLOSE = 'Close'
export const KEYMAP = [
  { keys: ['Ctrl', '/'], does: 'Show these shortcuts' },
  { keys: ['Alt', 'L'], does: 'Go to the latest message' },
  { keys: ['Alt', 'C'], does: 'Go to the latest card' },
  { keys: ['Alt', 'N'], does: 'Go to the next card' },
  { keys: ['Alt', 'P'], does: 'Go to the previous card' },
  { keys: ['Alt', 'M'], does: 'Go to the message box' },
  { keys: ['Alt', 'R'], does: 'Hear the latest message again' }
]
/** What "Show checks" is called, in a conversation's header and in Settings. */
export const SHOW_CHECKS = 'Show checks'

// Name aliases (PRD 6.5): the other spellings of a name, on Profile and in the conversation's card.
export const otherSpellingsLabel = (what: string) => `Other spellings of ${what}`
export const SPELLINGS_HINT =
  'A short form, a former name or another script, as you write it. Each one counts as this name when your words are checked.'
export const SPELLING_LABEL = 'Another spelling'
export const ADD_SPELLING = 'Add'
export const removeSpellingLabel = (x: string) => `Remove the spelling ${x}`

// The one next step for a job (domain/nextStep.ts, #301), in the same words on the Jobs table, the job conversation's
// cards and Today. No day counts (PRD 6.8, #210): only "today" and "tomorrow" are named.
const MEETING: Record<Meeting, string> = { screen: 'recruiter screen', interview: 'interview' }
const soon = (n: number) => (n === 0 ? ': it’s today' : n === 1 ? ': it’s tomorrow' : '')
const decide = (company: string, days?: number) =>
  days === undefined
    ? `Decide on the offer from ${company}, and ask when they need your answer`
    : days < 0
      ? `Check in with ${company} about the offer: the decide-by date has passed`
      : days === 0
        ? `Decide on the offer from ${company} today`
        : days === 1
          ? `Decide on the offer from ${company} by tomorrow`
          : `Decide on the offer from ${company} by the date they gave`

/** The words for a job's next step. */
export function nextStepWords(step: NextStep, t: Pick<Target, 'company' | 'role'>): string {
  const c = t.company
  switch (step.kind) {
    case 'own':
      return step.text
    case 'follow-up':
      return step.daySet ? `Follow up with ${c}: it's the day you set` : `Follow up with ${c} if you haven't heard back`
    case 'wait':
      return step.on
        ? `Wait for a reply, and follow up with ${c} on ${step.on}`
        : `Wait for a reply, and follow up with ${c} a week after you applied`
    case 'prepare':
      return `Prepare for your ${MEETING[step.meeting]} at ${c}${step.inDays === undefined ? '' : soon(step.inDays)}`
    case 'follow-up-meeting':
      return `Follow up with ${c} after your ${MEETING[step.meeting]}`
    case 'decide':
      return decide(c, step.inDays)
    case 'after-no':
      return `${c} said no this time.`
    case 'tell-others':
      return 'Let the other companies know'
    case 'done':
      return 'Nothing more to do'
    case 'skip':
      return 'Put this time into a better-fit job. Your answers are kept for the others.'
    case 'deal-breaker':
      return `Answer the question about a deal-breaker at ${c} first`
    case 'ask-sponsor':
      return `Not stated: ask the recruiter at ${c} whether they sponsor before you spend time on this`
    case 'read':
      return `Read the fit for ${t.role} at ${c}`
    case 'answer':
      return step.asks === 1
        ? `Answer a question about a must-have at ${c} first`
        : `Answer ${step.asks} questions about must-haves at ${c} first`
    case 'contact':
      return step.apply
        ? `Apply to ${c}, and tell ${step.name}, the contact you added, so they can pass your name on`
        : `Ask ${step.name}, the contact you added, about the role at ${c}, or for a referral`
    case 'network':
      return step.apply ? `Ask who you know at ${c}, then apply` : `Ask who you know at ${c} for a referral`
  }
}

const confirmFacts = (n: number, company: string) =>
  `Confirm ${n} ${n === 1 ? 'fact' : 'facts'} your resume for ${company} relies on`
/** A step the person typed, named with its company where it stands alone in a list. */
const stepAt = (step: string, company: string) => `${step} · ${company}`

/** The words for one item on Today's list, or a suggestion above the Jobs table. */
export function actionWords(a: Action): string {
  if (a.kind === 'review-facts') return confirmFacts(a.count, a.company)
  return a.step.kind === 'own' ? stepAt(a.step.text, a.target.company) : nextStepWords(a.step, a.target)
}

// What a delete keeps (PRD 6.7, #311): one list for Settings and every delete toast, so they say the same thing.
/** What deleting a message, a conversation or all conversations keeps. Delete everything removes all of them. */
export const DELETE_KEEPS = [
  'facts',
  'jobs',
  'fit reads',
  'resumes',
  'plans',
  'drafts',
  'contacts',
  'credentials',
  'other spellings',
  'career breaks'
] as const
const keptWords = `${DELETE_KEEPS.slice(0, -1).join(', ')} and ${DELETE_KEEPS[DELETE_KEEPS.length - 1]}`
/** "Your facts, jobs, … and career breaks are kept." */
export const KEPT = `Your ${keptWords} are kept.`

// This week's shortlist (PRD 6.8, #303): the same groups on Jobs and in the conversation's card. No score, no rank.
export const SHORTLIST = 'This week’s shortlist'
export const SHORTLIST_GROUPS = {
  thisWeek: 'This week',
  afterThat: 'After that',
  answerFirst: 'Answer first',
  skip: 'Skip these'
} as const
/** Under the shortlist: how code sorted it. */
export const SHORTLIST_NOTE =
  'Sorted by CareerOS from the jobs you still have to apply for: tier first, then the newest fit read. It changes as you read and answer.'
/** With nothing read yet: where the shortlist comes from. */
export const SHORTLIST_EMPTY = 'The shortlist comes from fit reads. Read the fit of a job you want, and it shows here.'
// What is never sent to Claude (PRIVACY.md, #313): one fixed list. Settings shows it, and settings/privacy.test.ts
// checks that PRIVACY.md names each item in these exact words. A contact's name, company and role are not on it: the page
// never sends them, but coach mode in the person's own Claude chat reads the contacts collection when asked (PRD v2.5
// 10.3, #536), and PRIVACY.md says so.
export const NEVER_SENT = [
  'Your answers to deal-breaker and must-have questions',
  'Your notice period',
  "Your contacts' private notes",
  'The notes in your network log',
  'The reason for a career break',
  'A message where you write words of crisis'
] as const

/**
 * Who writes the coaches' replies (#429, Claude-written since #512): one sentence for the chat's info panel and
 * Settings, matching PRIVACY.md ("Conversations with Claude-written replies" and "with set replies").
 */
export const COACH_WORDS =
  "replies are written by Claude where it is available, and set by CareerOS from your facts where it isn't. Code checks what Claude writes about you against your facts before you see it."

// ───────── pace (#343, PRD 9.6): Take a break and quieter mode, in Settings, the conversation menu and Today
export const PACE = 'Pace'
export const QUIET_MODE = 'Quieter mode'
export const QUIET_HINT =
  'One card at a time in each answer, no counts, and one thing on Today. The support lines always stay.'
export const QUIET_ON = 'Turn on quieter mode'
export const QUIET_OFF = 'Turn off quieter mode'
export const TAKE_A_BREAK = 'Take a break'
export const BREAK_HINT =
  'Pauses Today’s suggestions, the coach’s starter suggestions, follow-up reminders and scheduled coach briefings. Nothing is lost, and nothing piles up while you’re away.'
export const BREAK_FOR = { day: 'For today', week: 'For a week', open: 'Until I pick up again' } as const
export const PICK_UP_AGAIN = 'Pick up again'
/** Said when a pace control changes, since the button that was pressed goes away (#463). */
export const QUIET_NOW_ON = 'Quieter mode is on.'
export const QUIET_NOW_OFF = 'Quieter mode is off.'
export const BREAK_STARTED = 'You’re taking a break. Pick up again whenever you like.'
export const PICKED_UP = 'Welcome back. Suggestions are on again.'
export const onBreakUntil = (until: string) =>
  until === 'open' ? 'You’re taking a break.' : `You’re taking a break until ${until}.`
export const BREAK_TODAY_LINE =
  'Nothing here will ask anything of you while you’re on a break. Come back whenever you like.'
/** On a break, under Today's line (PRD v2.5 9.4, #538). */
export const BREAK_BRIEFINGS =
  'Coach briefings are paused too. Anything you ask Claude to find in a chat waits here until you’re back.'
export const BACK_ONE_THING = 'One thing to start with. The rest can wait.'
export const MORE_CARDS = 'More'
export const moreCardsLabel = 'Show the rest of this answer'

/** What happened, in a line of the network log (PRD v2.5 7.2): the Network tab and the chat's Log card. */
export const INTERACTION_WORDS: Record<InteractionKind, string> = {
  messaged: 'Messaged',
  replied: 'They replied',
  call: 'Call or coffee',
  intro: 'Intro made',
  referral: 'Referral submitted',
  thanks: 'Thank-you sent'
}
/** A 'YYYY-MM-DD' day as "December 3", with the year when it isn't this year's. */
export const monthDay = (day: string, today: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
    ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {})
  })
