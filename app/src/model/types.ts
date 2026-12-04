import type { AiReason, Tier } from '../runtime/types'

export type Id = string
export type Review = 'unreviewed' | 'confirmed' | 'rejected'
export interface Source {
  id: Id
  kind: 'resume' | 'linkedin' | 'link' | 'typed' | 'posting'
  name: string
  url?: string
  text: string
  addedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
/** @internal test seam */
/**
 * What made a document or record Claude generated: the task, its version (raised on any change to its prompt or schema),
 * the tier it ran at and when. Missing on what the person added by hand and on documents saved before it was kept,
 * which reads as "unknown".
 */
export interface Generated {
  task: string
  version: number
  tier: Tier
  at: string
}
export interface Prov {
  sourceId: Id
  quote: string
  review: Review
  /** True when Claude's wording of the fact is not the quote word for word, so the person should compare them. */
  changed?: boolean
  /** A role's employer line, when the role is listed under it: the quote then holds only the role's own lines (#433). */
  anchor?: string
  /** The task that read the record. Missing on records added by hand and on older records ("unknown"). */
  gen?: Generated
  /** When the person last confirmed, rejected or reset the review. Missing until then, and on older records. */
  reviewedAt?: string
}
interface Base {
  id: Id
  prov: Prov
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
/** @internal test seam */
export interface Person extends Base {
  kind: 'person'
  name: string
  headline?: string
  email?: string
  phone?: string
  location?: string
}
export interface Position extends Base {
  kind: 'position'
  organization: string
  title: string
  start?: string
  end?: string
  location?: string
  /** The title in plain words, typed by the person, shown beside the real title (never instead of it). */
  plainTitle?: string
  /** Other spellings of the organization the person uses: a transliteration, an abbreviation, a former name. */
  aliases?: string[]
} // dates 'YYYY' or 'YYYY-MM'; end 'present' allowed
/** @internal test seam */
export interface Education extends Base {
  kind: 'education'
  school: string
  degree?: string
  field?: string
  end?: string
  /** Other spellings of the school or degree ("IIT-B", "BTech"). */
  aliases?: string[]
}
/** Where a licence, certification, clearance or degree recognition stands, as the person says (PRD 6.5). */
export type CredentialStatus =
  | 'active'
  | 'in-progress'
  | 'lapsed'
  | 'expired'
  /** A clearance the person is eligible for but not read in to (#442). */
  | 'eligible'
  /** A degree recognition applied for (#442). */
  | 'applied'
  /** A degree assessed as equivalent, not yet recognised by a licensing or regulatory body (#442). */
  | 'assessed'
export const CREDENTIAL_STATUSES: CredentialStatus[] = [
  'active',
  'in-progress',
  'lapsed',
  'expired',
  'eligible',
  'applied',
  'assessed'
]
/** The statuses that fit a type of credential (#442): only "active" is ever held. */
export function statusesFor(type: CredentialType | '' | undefined): CredentialStatus[] {
  if (type === 'clearance') return ['active', 'eligible', 'in-progress', 'lapsed', 'expired']
  if (type === 'recognition') return ['active', 'applied', 'assessed', 'in-progress', 'expired']
  if (type === 'licence' || type === 'certification') return ['active', 'in-progress', 'lapsed', 'expired']
  return CREDENTIAL_STATUSES
}
/** What kind of credential it is (PRD 6.5), as the person says. Missing on older records and when not said. */
export type CredentialType = 'licence' | 'certification' | 'clearance' | 'recognition'
export const CREDENTIAL_TYPES: CredentialType[] = ['licence', 'certification', 'clearance', 'recognition']
interface Credential extends Base {
  kind: 'credential'
  /** Always the person's or the source's exact words ("RN", never "Registered Nurse" when they wrote "RN"). */
  name: string
  issuer?: string
  issued?: string
  /** The state, province or country it holds in, typed by the person. */
  region?: string
  /** Set only by the person, never read from a source: "in progress" is never shown as held. */
  status?: CredentialStatus
  /** Set only by the person, like the status. */
  type?: CredentialType
  aliases?: string[]
}
interface Skill extends Base {
  kind: 'skill'
  name: string
  aliases?: string[]
}
/** @internal test seam */
export interface Link extends Base {
  kind: 'link'
  label: string
  url: string
}
export interface Achievement extends Base {
  kind: 'achievement'
  positionId?: Id
  text: string
  numbers: string[]
  /** "Your words": the person describes the fact with this id in their own words, adding no new facts. */
  bridgeOf?: Id
}
export type Rec = Person | Position | Education | Credential | Skill | Link | Achievement
/** A record as Claude proposes it: no ids, no source, no review, and a quote. */
type Proposed<R> = R extends Rec
  ? Omit<
      R,
      'id' | 'updatedAt' | 'prov' | 'positionId' | 'bridgeOf' | 'plainTitle' | 'aliases' | 'region' | 'status' | 'type'
    > & {
      prov: { quote: string; changed?: boolean; anchor?: string }
      positionRef?: number
    }
  : never
export type DraftRec = Proposed<Rec>
export type ReqTier = 'gate' | 'core' | 'listed' | 'boilerplate'
export interface Requirement {
  id: Id
  text: string
  tier: ReqTier
  quote: string
}
export type Status =
  | 'To apply'
  | 'Applied'
  | 'Recruiter screen'
  | 'Interviewing'
  | 'Offer'
  | 'Accepted'
  | 'Declined'
  | 'Rejected'
  | 'Withdrawn'
  | 'Skipped'
export interface Target {
  id: Id
  sourceId: Id
  url?: string
  company: string
  role: string
  location?: string
  pay?: string
  postedOn?: string
  requirements: Requirement[]
  knockouts: string[]
  tier: 1 | 2 | 3 | 4
  tierSetBy: 'app' | 'person'
  reason: string
  nextStep: string
  /** Who wrote the next step: 'person' when they typed it, and then it wins on every screen (domain/nextStep.ts). Missing is 'app'. */
  nextStepBy?: 'app' | 'person'
  status: Status
  /** The day the status last changed, 'YYYY-MM-DD' in the person's time zone. Missing on jobs saved before it was kept. */
  statusSince?: string
  /**
   * The one date that matters in the current status, 'YYYY-MM-DD', set by the person: follow up on (Applied), the
   * screen or interview day (Recruiter screen, Interviewing), decide by (Offer). Cleared when the status changes.
   */
  dueOn?: string
  contact?: string
  addedAt: string
  /** The task that read the posting, when Claude read it. Missing when it was added by hand and on older documents. */
  gen?: Generated
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
export type FitResult = 'met' | 'partly' | 'transferable' | 'new'
export type Verdict = 'apply' | 'apply-with-referral' | 'skip'
export interface FitRead {
  id: Id
  targetId: Id
  items: { requirementId: Id; result: FitResult; recordIds: Id[]; note: string }[]
  gaps: Id[]
  verdict: Verdict
  reason: string
  createdAt: string
  /** The verdict and reason before the person's answers about must-haves were applied, so answers can change later. */
  baseVerdict?: Verdict
  baseReason?: string
  /** Must-haves the profile cannot show and the person has not answered yet: the fit read asks about these. */
  asks?: Id[]
  /** The task that made it. Missing on older documents ("unknown"). */
  gen?: Generated
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
/** The kind of a must-have, read by code from its words. */
export type GateKind =
  | 'work-authorization'
  | 'relocation'
  | 'onsite'
  | 'location'
  | 'travel'
  | 'clearance'
  | 'licence'
  | 'language'
  | 'notice'
  /** "Will you need them to sponsor you?": yes means the person needs sponsorship (PRD 9.9). */
  | 'sponsorship'
  /** "Is your experience usually accepted in its place?" about a degree, for one job (PRD 9.7). Never read from words. */
  | 'degree'
  /** The roles the person picked as counting toward a years requirement in a field, for one job. Never read from words. */
  | 'years'
  | 'other'
/**
 * "with-adjustments" counts as yes and is kept for that one job only (PRD 9.7, D9). "with-sponsorship" is from before the
 * sponsorship question had its own card; it is still read. "not-sure" is only offered for a degree.
 */
export type GateAnswer = 'yes' | 'no' | 'with-adjustments' | 'with-sponsorship' | 'not-sure'
/** What the person said about a kind of must-have. Kept on its own, never printed on a resume or in LinkedIn edits. */
export interface EligibilityAnswer {
  /** The kind of must-have for work authorization and relocation; for the rest, the kind and the requirement's words. */
  key: string
  kind: GateKind
  /** The requirement as the job put it when the person answered. */
  asked: string
  answer: GateAnswer
  /** For a years answer: the roles the person picked as counting toward it. */
  roles?: Id[]
  updatedAt: string
}
export type Section = 'summary' | 'experience' | 'skills' | 'education' | 'credentials'
export interface ResumeLine {
  id: Id
  section: Section
  positionId?: Id
  text: string
  restsOn: Id[]
  needsConfirm: boolean
}
/**
 * What the person chose to leave off one tailored resume. It is the person's choice alone: it never changes or rejects
 * a record, never reaches a fit read or Claude, and Claude never proposes it. Empty lists are not stored.
 */
export interface LeaveOut {
  /** Positions, education and credentials left off this resume entirely. */
  records: Id[]
  /** Positions printed without their dates; education and credentials printed without their year. */
  dates: Id[]
  /** This position and every older one print under Earlier Experience as one line each, title and employer, no dates. */
  foldFrom?: Id
}
export interface ResumeDoc {
  id: Id
  targetId: Id
  lines: ResumeLine[]
  createdAt: string
  /** Missing on resumes saved before leaving out existed (#72), and when nothing is left out. */
  leaveOut?: LeaveOut
  /** The task that made it. Missing on older documents ("unknown"). */
  gen?: Generated
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
export interface Direction {
  wants: string
  limits: string
  skipped: boolean
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
/** Small choices the person makes about how the app looks, kept in meta `prefs`. */
export interface Prefs {
  /** Show checks: each sentence becomes a row with the facts it rests on. Off by default. */
  showChecks: boolean
  /** The colour theme. Left out, it follows the system. */
  theme?: Theme
  /**
   * Where the person is searching. CareerOS 2.5 is for the US only (PRD v2.5 D2), so nothing asks it any more; the
   * format 4 migration sets it to 'us' for everyone (#510). A file from before it may name another country.
   */
  searching?: Searching
  /**
   * The one-time note that CareerOS now focuses on tech jobs in the US (#510): true from the format 4 migration for
   * someone whose answer was another country, false once they press OK.
   */
  usNote?: boolean
  /**
   * The notice period the person gave before 2.5, when their country asked it. US notice must-haves are asked Yes or
   * No, so nothing asks it now; screen prep still shows one given before. Never sent to Claude: it is kept in the
   * `private` collection (PRD v2.5 10.3), and the repo reads it back in.
   */
  notice?: Notice
  /** Today's "Done so far" is hidden (#210). */
  hideDone?: boolean
  /** The month the person's money plan runs to, 'YYYY-MM', shown back only to them. */
  runway?: string
  /** How a message is sent: Enter (Shift+Enter for a new line), or Ctrl+Enter, so Enter starts a new line (#215). */
  sendKey?: 'enter' | 'ctrl-enter'
  /** When a screen reader hears a coach's reply: once it is complete, or as it arrives (streamed text is 2.0b). */
  hear?: 'complete' | 'as-it-arrives'
  /** Quieter mode (#343): one card per coach answer, no counts, one thing on Today. */
  quiet?: boolean
  /** Take a break (#343): suggestions and nudges pause until this day ('YYYY-MM-DD'), or until picked up ('open'). */
  breakUntil?: string
  /** The day the person picked up again after a break: that day Today shows one thing, never an overdue list. */
  backFrom?: string
  /** The last day the app was opened, 'YYYY-MM-DD', for "Welcome back" after weeks away. */
  lastSeen?: string
  /** The backup kept before an update whose notice the person dismissed (#281); a later update's notice shows again. */
  updateSeen?: string
  /** The last day Export backup saved a file, 'YYYY-MM-DD' (#290). */
  lastBackupAt?: string
  /** Today's "Back up your data" waits 30 days from this day, 'YYYY-MM-DD': first start, or the last "Not now" (#290). */
  backupRemindFrom?: string
  /** When the person said Not now to a scheduled briefing that didn't run (#538), ISO: missed runs before it are seen. */
  missedSeen?: string
  /** Something has been in From Claude (#538): its "Nothing from Claude yet" shows only before then. */
  inboxUsed?: boolean
  /** "Tell me when a briefing arrives" (#540): a desktop notification in the installed window. Off by default. */
  notify?: boolean
  /** ISO: briefings up to this time have had their chance of a notification (#540), so none is said twice. */
  notifySince?: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
/** Where the person is searching: the US only in 2.5 (PRD v2.5 Appendix A). */
type Searching = 'us'
/** How soon the person can start: now, 2 weeks, 1 month, 2 months, or 3 months or more. */
export type Notice = 'now' | '2-weeks' | '1-month' | '2-months' | '3-months-plus'
export type Theme = 'system' | 'light' | 'dark'

// ───────── 2.0 conversations (docs/specs/chat.md)

/** The coaches CareerOS ships (PRD v2.5 6.1). Their ids are reserved: a person's own coach never takes one. */
export const BUILT_IN_COACHES = ['career', 'skill', 'interview', 'networking', 'offer'] as const
export type BuiltInCoachId = (typeof BUILT_IN_COACHES)[number]
/**
 * A coach a message can come from (PRD v2.5 6.4): a built-in id, or a person's own coach's id (`coach_<random>`). A
 * stored id whose coach is gone is answered by the Career coach.
 */
export type CoachId = string
export const isBuiltInCoach = (id: string): id is BuiltInCoachId => (BUILT_IN_COACHES as readonly string[]).includes(id)
/**
 * What a coach that joins by a hand-over is told, written by code (docs/specs/coaches.md): the conversation's job, if
 * any, and the records the earlier coaches' sentences cited. Never a sentence of the transcript.
 */
export interface HandoverBrief {
  targetId?: Id
  recordIds: Id[]
}
/** What a conversation is about: a topic, or one saved job. */
type Topic = { kind: 'topic' } | { kind: 'job'; targetId: Id }
/**
 * The guided actions a coach can offer as quick replies. Their words are in the chat feature's copy, so a stored
 * conversation keeps only the ids.
 */
export type ReplyId =
  | 'add-resume'
  | 'look-at-job'
  | 'what-can-you-do'
  | 'read-job'
  | 'read-page'
  | 'read-as-job'
  | 'add-to-profile'
  | 'just-talk'
  | 'open-profile'
  | 'open-jobs'
  // Getting started (docs/specs/chat.md): how the person is, then where to begin.
  | 'mood-laid-off'
  | 'mood-searching'
  | 'mood-changing'
  | 'mood-skip'
  // The 2.1 first run (PRD 6.2): the rest of the welcome buttons and a career break.
  | 'mood-working'
  | 'mood-returning'
  | 'mood-military'
  | 'mood-new'
  | 'mood-other'
  | 'mood-hard'
  | 'add-break'
  /** Under a distress reply: the support lines, one press away (PRD 9.6). */
  | 'show-lines'
  | 'see-sample'
  | 'just-ask'
  // The job conversation (docs/specs/chat.md): several links at once, and the fit read's actions not built yet.
  | 'read-jobs'
  | 'draft-note'
  | 'ask-skill-gap'
  // The Skill coach (docs/specs/chat.md): what to learn first, a switch after Stay, and rethinking the target roles.
  | 'learn-first'
  /** The Skill map (docs/specs/skills.md): "What skills do my jobs ask for?". */
  | 'skill-map'
  | 'to-skill'
  | 'rethink-targets'
  // Drafts and the way in (docs/specs/chat.md): a referral ask to a contact, after the "who do you know?" note, an
  // informational-interview request, a follow-up, and the flags a recruiter will see.
  | 'draft-referral'
  | 'got-a-name'
  | 'nobody-yet'
  | 'draft-informational'
  | 'draft-follow-up'
  /** Next to the "who do you know?" note, for a new graduate or someone new to the country: the school note (#308). */
  | 'draft-school'
  | 'see-flags'
  /** After "What can you do?": the Roles that fit card, in any conversation (#299). */
  | 'roles-fit'
  /** "Which three should I do this week?": the shortlist card, after a Batch summary or "What can you do?" (#303). */
  | 'shortlist'
  // When a job couldn't be read: read it again, or paste the posting's text instead of the link.
  | 'try-again'
  | 'paste-instead'
  // The Credential card (PRD 6.5): add a licence, certification, clearance or degree recognition in the conversation.
  | 'add-credential'
  /** Add a clearance as a credential, in the person's own words; offered before 2.5 (#506), still read. */
  | 'add-clearance'
  /** "Tell me about yourself": the pitch, from confirmed facts (#337). */
  | 'my-pitch'
  /** In a job's conversation: a sheet for the recruiter screen (#338). */
  | 'screen-prep'
  /** Returners (#339): the routes back in, and help to word an explanation of a break. */
  | 'see-routes'
  | 'explain-break'
/** One checked sentence: its text and the records it rests on (none for a general sentence). */
export interface SentenceItem {
  text: string
  facts: Id[]
  /** The posting's words a template put in the sentence (a requirement's text): checked against, never evidence (#435). */
  posting?: string
}
/**
 * The kinds of next step a coach turn may end with (PRD v2.5 section 5.1, #516), and the record each names: a saved
 * job, a fact, none, or a prompt for Claude chat (#517). Claude picks kinds and record ids; code draws each button and
 * runs it. M17 to M19 add kinds for contacts, learning and the inbox here, with their words and actions in the chat
 * feature. `askInChat` and `keepGoing` are code's own (the by-hand fallback and Continue at a limit), never Claude's.
 */
export const NEXT_ACTIONS = {
  openJob: 'job',
  readFit: 'job',
  talkJob: 'job',
  prepInterview: 'job',
  draftFollowUp: 'job',
  confirmFact: 'fact',
  addResume: 'none',
  reviewFacts: 'none',
  rolesFit: 'none',
  skillMap: 'none',
  shortlist: 'none',
  myPitch: 'none',
  takeBreak: 'none',
  inChat: 'prompt',
  askInChat: 'prompt',
  keepGoing: 'none'
} as const satisfies Record<string, 'job' | 'fact' | 'none' | 'prompt'>
export type NextAction = keyof typeof NEXT_ACTIONS
export const NEXT_ACTION_NAMES = Object.keys(NEXT_ACTIONS) as [NextAction, ...NextAction[]]
/** The kinds only code adds: never offered to Claude. */
export const CODE_STEPS: readonly NextAction[] = ['askInChat', 'keepGoing']
/** The longest prompt a Claude chat step carries. */
export const MAX_PROMPT = 500
/** One next step: its kind, the record it names, and why, a sentence that passed the claim check (left out if not). */
export interface NextStep {
  action: NextAction
  target?: Id
  why?: { text: string; facts: Id[] }
  /** For a Claude chat step: the prompt the person copies (#517). */
  prompt?: string
}
/** At most this many next steps in one turn. */
export const MAX_NEXT_STEPS = 5
/** The items of the First-week plan, in order. Their words are in the chat feature's copy. */
export const FIRST_WEEK_ITEMS = ['resume', 'tell', 'job', 'dates', 'money', 'proud', 'break'] as const
export type FirstWeekItem = (typeof FIRST_WEEK_ITEMS)[number]
/**
 * A card: a typed result that points at the records it shows, never a copy of their text. Later cards (job, fit read,
 * learning plans) add a member here and to the schema.
 */
type Card =
  /** "Added to your profile", from before Facts found; stored conversations may still hold it. */
  | { type: 'source'; sourceId: Id }
  /** The records read from one source, drawn live from the records. */
  | { type: 'facts'; sourceId: Id }
  /** The fixed First-week plan, drawn live from its Plan. */
  | { type: 'first-week'; planId: Id }
  /** The optional questions about the role wanted and what the person won't accept, saved as the direction. */
  | { type: 'direction' }
  /** Fixed support resources, shown when the person's words match a crisis phrase (PRD 9.6). */
  | { type: 'wellbeing'; dismissed?: boolean }
  /** A saved job, drawn live from the target. */
  | { type: 'job'; targetId: Id }
  /**
   * A deal-breaker or must-have the profile doesn't show (PRD 9.9): "Can you meet this?". `check` is which deal-breaker,
   * or 'must' for another must-have the fit read asks about; `key` is the answer's key, so the answer is drawn live.
   */
  | { type: 'question'; targetId: Id; check: 'work' | 'place' | 'years' | 'pay' | 'sponsor' | 'must'; key: string }
  /** Several questions for one job, asked together once (PRD 9.9). Each is drawn live from its answer, as above. */
  | {
      type: 'questions'
      /** The one job they are for; or, with targetIds, the first of several jobs (PRD 9.9). */
      targetId: Id
      /** Several jobs' deal-breakers asked together, once (batchQuestions): each answer applies to all of them. */
      targetIds?: Id[]
      items: { check: 'work' | 'place' | 'pay' | 'sponsor' | 'must'; key: string }[]
    }
  /** The fit read of a job: its deal-breakers, then the latest read, drawn live. */
  | { type: 'fit'; targetId: Id }
  /** Several links read as jobs: how many were tried, the jobs read, and whether the person stopped it. */
  | { type: 'batch'; total: number; tried: number; targetIds: Id[]; stopped?: boolean }
  /** A run that stopped partway (a closed tab), with Continue and Leave it: drawn live from the run (model/runs.ts). */
  | { type: 'run'; runId: Id }
  /** A coach suggests a switch, and the waiting question goes to that coach on Switch (PRD 6.6). `choice` is the pick. */
  | { type: 'handover'; to: CoachId; choice?: 'switch' | 'stay' }
  /** The gaps across every saved job's latest fit read, drawn live (docs/specs/skills.md). */
  | { type: 'gaps' }
  /** The Skill map: the person's skills, the facts behind each and the jobs that ask for them, drawn live (skills.md). */
  | { type: 'skill-map' }
  /** This week's shortlist (#303): the jobs still to apply for, in groups with no score, drawn live (domain/shortlist.ts). */
  | { type: 'shortlist' }
  /**
   * A fact beside the person's wording of it (PRD decision 2): for a gap, or with no `gap` for a role from the Bridge
   * offer. `savedId` is the "your words" record saved through the profile's own path; `dismissed` when the person chose
   * not to.
   */
  | {
      type: 'bridge'
      recordId: Id
      gap?: string
      savedId?: Id
      dismissed?: boolean
      /** Wordings Claude suggested that passed the Bridge check (#336). Nothing is saved until "Save as my words". */
      suggested?: string[]
    }
  /**
   * Getting started (PRD 6.2 step 5), before 2.5 (#506): "Say this in <field> words?" for up to three of the source's
   * roles, drawn live. No longer offered; still drawn in conversations that have it. `dismissed` on Not now.
   */
  | { type: 'bridge-offer'; sourceId: Id; dismissed?: boolean }
  /**
   * Roles that fit (PRD 6.2 step 6): the person's own role titles, proposed by code from their facts, drawn live.
   * `picked` is the title the person aimed for (perhaps edited); `dismissed` when they chose none.
   */
  | { type: 'roles'; picked?: string; dismissed?: boolean }
  /** A learning plan for one gap, drawn live from its Plan, or from the path the plan became (format 4). */
  | { type: 'plan'; planId: Id }
  /** A learning path for one gap (PRD v2.5 8.1), made in the conversation and drawn live from it (#530). */
  | { type: 'path'; pathId: Id }
  /** A draft message for one job, drawn live from its Draft (PRD 9.10). */
  | { type: 'draft'; draftId: Id }
  /** The person's "Tell me about yourself" pitch (#337), a document in the drafts collection, drawn live. */
  | { type: 'pitch'; draftId: Id }
  /**
   * Recruiter-screen prep for one job (#338): the likely questions with outlines of an answer, each outline sentence
   * with the records it rests on, Claude-written and checked or none. The lines on work, place, notice and pay are
   * drawn live by code from the person's answers, never stored here.
   */
  /** The routes back in after a break (#339), in fixed words for the US. */
  | { type: 'routes' }
  /** A story (#354): its draft until the person saves it, then drawn live from the saved story. */
  | { type: 'story'; storyId?: Id; draft?: Omit<Story, 'id' | 'createdAt' | 'updatedAt' | 'rev'>; removed?: true }
  /**
   * A mock interview (#355): the questions code chose, the person's own answers and the feedback on each. A run
   * document keeps its progress, so a reload resumes it.
   */
  | {
      type: 'mock'
      runId?: Id
      targetId?: Id
      interviewer: Interviewer
      turns: MockTurn[]
      ended?: 'done' | 'stopped'
    }
  /** Prep for one job's interview (#356), drawn live by code from the job, its fit read and the saved stories. */
  | { type: 'interview-prep'; targetId: Id }
  /**
   * A First 90 days plan for a job the person accepted (#361): the steps drawn live by code, with Claude's checked
   * wording if any. Nothing is saved until Save this plan; then `planId` points at the plan.
   */
  | { type: 'first-90'; targetId: Id; planId?: Id; wording?: Record<string, string> }
  /** The person's offers side by side (#358), drawn live by code from their own figures. */
  | { type: 'offers' }
  /** Add or edit an offer (#358): the form, until saved or cancelled. */
  | { type: 'offer-form'; offerId?: Id; saved?: Id; dismissed?: true }
  /** An outreach plan (#357): one step at a time; saved as a plan of kind `outreach`. */
  | { type: 'outreach'; planId?: Id; targetIds: Id[] }
  | {
      type: 'screen-prep'
      targetId: Id
      questions: { question: string; outline: SentenceItem[] }[]
      by?: 'claude'
    }
  /**
   * A contact proposed from the person's own typed words, which `quote` holds; the fields are what code read from them,
   * or what the person changed. Once added, only `contactId` is kept (the other fields are emptied) and the card is
   * drawn live from the contact (#428). `dismissed` when the person chose not to.
   */
  | {
      type: 'contact'
      quote: string
      name: string
      company: string
      role?: string
      how?: string
      contactId?: Id
      dismissed?: boolean
    }
  /**
   * A log entry from the person's own words (PRD v2.5 7.2, #525): what happened with a contact they added, on a day.
   * Drawn live from the contact. `lineId` once saved to the log; `dismissed` when the person chose not to.
   */
  | { type: 'interaction'; contactId: Id; kind: InteractionKind; date: string; lineId?: Id; dismissed?: boolean }
  /** Flags a recruiter will see, found by code from the dates and titles; `notes` are the person's own explanations. */
  | { type: 'flags'; notes: { key: string; text: string }[] }
  /**
   * A credential (PRD 6.5), drawn live from its record. With no `recordId` it is the "Add a credential" form; once saved
   * it points at the record. `dismissed` when the person closed the form without saving. `credType` is the type the
   * form starts at (a clearance, in conversations from before 2.5); the person can change it.
   */
  | { type: 'credential'; recordId?: Id; dismissed?: boolean; credType?: CredentialType }
  /**
   * Name aliases (PRD 6.5): the other spellings of one role's organisation, school or credential, drawn live from its
   * record, with Add and Remove through the profile's own rules.
   */
  | { type: 'aliases'; recordId: Id }
  /**
   * Getting started, for a new graduate or someone new to the country (PRD 6.2, 9.9): work authorization in the US and
   * "Will you need them to sponsor you?", asked once and kept for every job. Drawn live.
   */
  | { type: 'work-questions' }
  /**
   * A career break (PRD 6.5), drawn live from it. With no `breakId` it is the "Add a career break" form; once saved it
   * points at the break. `dismissed` when the person closed the form without saving.
   */
  | { type: 'career-break'; breakId?: Id; dismissed?: boolean }
  /**
   * A Claude-written reply that failed before anything was shown (#335): what went wrong, in place, with "Try again".
   * `done` once the person tried again.
   */
  | { type: 'retry'; code: string; done?: boolean }
  /** Do this in Claude chat (#517): a ready prompt to copy into a Claude chat, which has tools this page lacks. */
  | { type: 'claude-chat'; prompt: string }
/**
 * The kinds of draft message (PRD 9.10). `school` asks the person's school, alumni group or career office for a name.
 * `accept`, `counter` and `questions` are replies to an offer (#360): accepting it as it is, one ask, or questions first.
 */
export type DraftKind =
  | 'who'
  | 'referral'
  | 'informational'
  | 'follow-up'
  | 'school'
  | 'search'
  | 'pitch'
  | 'accept'
  | 'counter'
  | 'questions'
/** The draft kinds that are messages to someone about one job: every kind but the pitch. */
export type MessageKind = Exclude<DraftKind, 'pitch'>

/** Where a plan or draft was made: the conversation, and its title then (shown once the conversation is deleted). */
export interface MadeIn {
  id: Id
  title: string
}

/**
 * A plan (PRD 11.1): the First-week plan, or a learning plan for one gap and the jobs that asked for it. A card in a
 * conversation points at it, and Today lists it; deleting the conversation keeps it. `done` holds what the person
 * ticked: First-week items, or a learning plan's weeks by their place.
 */
export type Plan = {
  id: Id
  targetIds: Id[]
  /** The person removed it from the conversation (a learning plan); it can be brought back. */
  removed?: boolean
  madeIn?: MadeIn
  createdAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
} & (
  | { kind: 'first-week'; done: FirstWeekItem[] }
  | {
      kind: 'learning'
      gap: string
      done: number[]
      /** How many weeks, 2 to 6, chosen by code from what the person asked; 3 when it isn't set (#341). */
      weeks?: number
      /**
       * Claude's wording of each week's step, checked (#341): no course, provider, link or figure. A week with none,
       * or whose wording failed, uses the fixed step.
       */
      wording?: (string | null)[]
    }
  /**
   * An outreach plan (#357): its jobs, in order; the jobs the person marked done; and the ways in they passed on
   * (`<targetId>:<way>`). The steps themselves are code's, from the jobs and contacts as they are now.
   */
  | { kind: 'outreach'; done: Id[]; passed: string[] }
  /**
   * A plan for the first 90 days in the job the person accepted (#361), its one job in `targetIds`. The steps are code's,
   * from fixed templates, the job and its fit read; `done` holds the steps ticked by id, `wording` Claude's checked
   * wording by step id.
   */
  | { kind: 'first-90'; done: string[]; wording?: Record<string, string> }
)

/**
 * A draft message for one job (PRD 9.10, 11.1), built by code from fixed templates and the records in `facts`, drawn
 * live. `leftOut` holds the sentences the person left out (by their key), `edited` the person's own edit of the whole
 * text, `appliedOn` the day they said they applied (a follow-up, when the job has none) and `newThing` the one new
 * thing they typed for a follow-up when no fact was left to add.
 */
export interface Draft {
  id: Id
  kind: DraftKind
  /** The job it is about. Empty for a pitch that is about no one job (#337) and a note about the search (#475). */
  targetId: Id
  contactId?: Id
  /** The offer a reply to an offer is about (#360). */
  offerId?: Id
  facts: Id[]
  leftOut: string[]
  edited?: string
  appliedOn?: string
  /** The person's own words on the card: one new thing in a follow-up, or what they ask for in a counter (#360). */
  newThing?: string
  /** The day the person copied it, 'YYYY-MM-DD': Today offers a follow-up later (#210). */
  copiedOn?: string
  /**
   * A pitch's sentences (#337), each with the records it rests on: written by Claude and checked, or by code from the
   * same records. Drawn live: a sentence on a fact rejected since is dropped, one on a fact not confirmed waits.
   */
  sentences?: { text: string; facts: Id[] }[]
  /** Claude wrote the pitch's sentences, or worded a message's slots (#344), and code checked them. */
  by?: 'claude'
  /**
   * Claude's wording of a message's sentences about the person's work (#344), by the sentence's key: each checked
   * against its confirmed fact. The greeting, the ask, the easy no, the job link and the sign-off stay fixed.
   */
  worded?: Record<string, string>
  madeIn?: MadeIn
  createdAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}

/** What an alias names. */
export const ALIAS_KINDS = ['organisation', 'school', 'product', 'other'] as const
/**
 * Other names for something that is not a record's own field (PRD 11.1): a company's old name, a school's short name.
 * A record's own `aliases` stay on the record. The name check reads these from #298.
 */
export interface Alias {
  id: Id
  name: string
  other: string[]
  kind: (typeof ALIAS_KINDS)[number]
  addedAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}

/**
 * Someone the person added (PRD 11.1): only ever from their own typed words or their own edit, never read from a page,
 * LinkedIn or anywhere else, and never sent to Claude.
 */
export interface Contact {
  id: Id
  name: string
  company: string
  /** Their role, as the person put it. */
  role?: string
  /** How the person knows them, from a fixed list (HOW_KNOWN); older contacts may hold their own words. */
  how?: string
  /**
   * The person's private note: never sent to Claude, never in a draft (PRD 11.1, decision C). Kept in the `private`
   * collection (PRD v2.5 10.3); the repo reads it back in.
   */
  note?: string
  /** The sentence a contact came from, kept by contacts from before 2.1. New contacts don't keep it (#213). */
  quote?: string
  /** Who they are to the person's search (PRD v2.5 7.1). Empty until the person sets it, as after an import. */
  relationship?: Relationship
  /** How well the person knows them. Empty until the person sets it. */
  warmth?: Warmth
  /** The day they were last in touch, 'YYYY-MM-DD': set by hand, or by logging an interaction (#525). */
  lastContact?: string
  /** One next step with them, in the person's words, and the day it's due ('YYYY-MM-DD') if they set one. */
  nextStep?: { text: string; due?: string }
  /** Saved jobs (target ids) the person linked to them. */
  targetIds?: Id[]
  /** The person's own tags, up to NETWORK_LIMITS.tags. */
  tags?: string[]
  addedAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}

// ───────── 2.5 network (PRD v2.5 7, docs/specs/model.md "Network")

/** Who a contact is to the person's search (PRD v2.5 7.1). */
export const RELATIONSHIPS = [
  'recruiter',
  'hiring-manager',
  'referrer',
  'peer',
  'former-colleague',
  'alumni',
  'manager',
  'mentor',
  'other'
] as const
export type Relationship = (typeof RELATIONSHIPS)[number]
/** How well the person knows a contact, closest first (PRD v2.5 7.1). */
export const WARMTHS = ['close', 'know-well', 'met-once', 'not-met'] as const
export type Warmth = (typeof WARMTHS)[number]
/** What happened, in an interactions log line (PRD v2.5 7.2). */
export const INTERACTION_KINDS = ['messaged', 'replied', 'call', 'intro', 'referral', 'thanks'] as const
export type InteractionKind = (typeof INTERACTION_KINDS)[number]

/**
 * One line of the network log (collection `interactions`, PRD v2.5 7.2): what happened with a contact, on a day, with
 * an optional short note in the person's words that code never sends to Claude.
 */
export interface Interaction {
  id: Id
  contactId: Id
  kind: InteractionKind
  /** 'YYYY-MM-DD'. */
  date: string
  note?: string
  addedAt: string
  updatedAt: string
  rev?: number
}

/** The kinds of event or community (PRD v2.5 7.3). */
export const EVENT_KINDS = ['meetup', 'conference', 'community', 'alumni', 'other'] as const
/** Whether the person is going: thinking about it, going, or went. */
export const EVENT_GOING = ['maybe', 'going', 'went'] as const

/**
 * A meetup, conference, online community or alumni event (collection `events`, PRD v2.5 7.3). Named NetworkEvent so it
 * never meets the DOM's Event.
 */
export interface NetworkEvent {
  id: Id
  name: string
  kind: (typeof EVENT_KINDS)[number]
  /** An https:// link, if any. */
  link?: string
  /** 'YYYY-MM-DD'; a community may have none. */
  date?: string
  /** The last day of an event over several days, 'YYYY-MM-DD'. */
  until?: string
  /** 'HH:MM', local. */
  time?: string
  /** Who hosts it or where, in the person's words ("hosted by Datadog"). */
  host?: string
  going?: (typeof EVENT_GOING)[number]
  /** Contacts to follow up with after it, by id: only people already in the contacts. */
  followUp: Id[]
  addedAt: string
  updatedAt: string
  rev?: number
}

// ───────── 2.5 learning (PRD v2.5 8, docs/specs/model.md "Learning")

/** One step of a learning path: what to do, about how many hours, the week of the path it falls in, and the tick. */
interface PathStep {
  /** Unique within its path. */
  id: string
  text: string
  /** The estimate, in hours (halves allowed). */
  hours: number
  /** 1 for the path's first week. */
  week: number
  done: boolean
}

/** Where a path's resource came from: the person added the link, or accepted it from Claude chat (PRD v2.5 5.3). */
export const RESOURCE_FROM = ['you', 'claude'] as const

/** A link on a learning path. Never a rating: only the link, its title and the page's own words. */
interface PathResource {
  /** Unique within its path. */
  id: string
  /** An https:// link. */
  link: string
  title?: string
  /** The page's own description, for one found in Claude chat (PRD v2.5 8.3). */
  says?: string
  from: (typeof RESOURCE_FROM)[number]
  /** The day it was added to the path, 'YYYY-MM-DD'. */
  added: string
}

/**
 * A learning path (collection `learningPaths`, PRD v2.5 8.1): a skill or topic, the gap and saved jobs it is for, its
 * steps, the hours a week the person can give (code works out the target date from them) and its resources. The search
 * step beside each week is code's, drawn from the person's jobs, never stored.
 */
export interface LearningPath {
  id: Id
  /** The skill or topic, in words. */
  goal: string
  /** The requirement's words it closes (domain/gaps.ts `Gap.text`), if it came from a gap. */
  gap?: string
  /** The saved jobs that ask for it. */
  targetIds: Id[]
  steps: PathStep[]
  hoursPerWeek: number
  /** The first day of week 1, 'YYYY-MM-DD'. */
  start: string
  resources: PathResource[]
  /** The learning plan it was made from by the format 4 migration (`4-learning-paths`); the plan is kept. */
  planId?: Id
  addedAt: string
  updatedAt: string
  rev?: number
}

/**
 * One line of the learning log (collection `learnLog`, PRD v2.5 8.2): what the person learned or built, on a day, and
 * for how long. One offered as a fact points at it: an unreviewed record, never used before the person confirms it.
 */
export interface LearnLogEntry {
  id: Id
  /** 'YYYY-MM-DD'. */
  date: string
  /** Halves allowed. */
  hours: number
  what: string
  /** An https:// link: a repo, a write-up or a certificate. */
  link?: string
  /** The path it belongs to, if any. */
  pathId?: Id
  /** The proposed fact made from it, if it was offered as one. */
  factId?: Id
  addedAt: string
  updatedAt: string
  rev?: number
}

// ───────── 2.5 inbox (PRD v2.5 5.3, 9.3, decision D5; docs/specs/model.md "Inbox")

/**
 * Where an item came from: the person's own Claude chat, a coach's scheduled run, or CareerOS itself when it opened and
 * a coach's run was due (a briefing on open, PRD v2.5 9.5, #539).
 */
export const INBOX_VIA = ['chat', 'schedule', 'open'] as const
/** A suggested step with a contact, named by id; its words are code's (the same kinds as This week). */
export const CONTACT_STEPS = ['referral', 'reconnect', 'follow-up', 'thank'] as const
/** A briefing's Due row: a follow-up with a contact, or a saved job's interview or deadline. */
export const DUE_KINDS = ['follow-up', 'interview', 'deadline'] as const

/** What every item carries. `accepted` is the app's own: Accept sets it, and Dismiss deletes the item. */
interface InboxBase {
  /** Letters, digits, `_` and `-` only: the item's document id too. */
  id: Id
  /** When Claude wrote it, ISO. */
  at: string
  via: (typeof INBOX_VIA)[number]
  /** The coach it came from, if any (a briefing always has one). */
  coach?: CoachId
  /** When the person accepted it, and the record it became. */
  accepted?: { at: string; id?: Id }
  rev?: number
}
/**
 * One item in the inbox (collection `inbox`), as Claude wrote it in the host chat or a scheduled run. Nothing here is
 * trusted: `ai/inbox.ts` checks each against `InboxItemSchema` and runs the claim check before anything shows, and
 * nothing in it changes a record until the person accepts it (D5). Prose about the person (`why`, `text`, `since`,
 * a next step's why) may mark facts with `[f:<id>]`, as in chat. Links start with https://.
 */
export type InboxItem = InboxBase &
  (
    | {
        kind: 'job'
        company: string
        role: string
        location?: string
        /** 'YYYY-MM-DD'. */
        posted?: string
        link: string
        /** The posting's own words. */
        says?: string
        why?: string
      }
    | { kind: 'contactStep'; contactId: Id; step: (typeof CONTACT_STEPS)[number]; targetId?: Id; why?: string }
    | { kind: 'resource'; title: string; link: string; says?: string; pathId?: Id; why?: string }
    | { kind: 'note'; text: string }
    | {
        kind: 'event'
        name: string
        eventKind: (typeof EVENT_KINDS)[number]
        date?: string
        time?: string
        place?: string
        link: string
      }
    | {
        kind: 'briefing'
        coach: CoachId
        /** Since last time, in sentences. */
        since?: string
        due: { kind: (typeof DUE_KINDS)[number]; contactId?: Id; targetId?: Id; date: string; time?: string }[]
        /** In suggestNext's shape (ai/next.ts). */
        next: { action: NextAction; why: string; target?: string; prompt?: string }[]
        /** The ids of the items this run added. */
        found: Id[]
      }
  )

/** The fixed labels for a career break (PRD 6.5): "Personal reasons" is the default. */
export const BREAK_LABELS = ['personal', 'caring', 'health', 'study', 'relocation', 'other'] as const
export type BreakLabel = (typeof BREAK_LABELS)[number]
/**
 * A career break (PRD 6.5, 11.1): dates and a fixed label. A reason the person types is kept only here: it stays out of
 * resumes, drafts and what Claude is sent unless they add it there themselves.
 */
export interface CareerBreak {
  id: Id
  /** 'YYYY' or 'YYYY-MM'. */
  start: string
  /** 'YYYY', 'YYYY-MM' or 'present'; missing when the person left it open. */
  end?: string
  label: BreakLabel
  /** The person's own note, private: kept in the `private` collection (PRD v2.5 10.3); the repo reads it back in. */
  reason?: string
  addedAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}

/** Typed text this long or longer is not the person's own words: it is treated as pasted (PRD 9.3). */
export const MAX_OWN_WORDS = 2000
export type Block =
  /** The person's own typed words, under MAX_OWN_WORDS characters. */
  | { kind: 'words'; text: string }
  /** Pasted material: always data, never instructions, never the person's own words. */
  | { kind: 'pasted'; as: 'link' | 'text'; text: string }
  | { kind: 'file'; name: string; size: number }
  /** Sentences that passed the claim check, the rule each dropped one failed, and the records the kept ones cite. */
  | {
      kind: 'sentences'
      items: SentenceItem[]
      leftOut: { rule: string }[]
      checkedAgainst: Id[]
      /** Rules kept but not shown: a fallback message, or a distress reply, never shows the left-out line (#330). */
      quiet?: true
      /** Claude wrote these sentences and code checked them (#335): the message's footer says so. */
      by?: 'claude'
    }
  | { kind: 'card'; card: Card }
  /** A coach joined; its words are drawn at render time. A hand-over keeps the brief the new coach was given (#352). */
  | { kind: 'divider'; coach: CoachId; brief?: HandoverBrief }
  | { kind: 'note'; text: string }
  /** Quick replies; `about` is the message they are about (a paste), `picked` the one chosen. */
  | { kind: 'replies'; options: ReplyId[]; picked?: ReplyId; about?: Id }
  /** Next steps (#516): drawn by code from each step's kind and record; `picked` is the one chosen, by its place. */
  | { kind: 'next'; steps: NextStep[]; picked?: number }
export type Message =
  | { id: Id; at: string; from: 'person'; blocks: Block[] }
  /** `hash`: the coach definition Claude wrote it under, when Claude wrote any of it (#352). */
  | { id: Id; at: string; from: 'coach'; coach: CoachId; blocks: Block[]; hash?: string }
/** A conversation without its messages, as the rail lists it. */
export interface ConversationHead {
  id: Id
  /** Made by code from the job or the first message; the person can rename it. */
  title: string
  titleBy: 'app' | 'person'
  topic: Topic
  /** Who the next message goes to. */
  coach: CoachId
  createdAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first. Missing on older documents, read as 0. */
  rev?: number
}
export interface Conversation extends ConversationHead {
  messages: Message[]
}

/**
 * The mock interviewers (#355), by the hiring-manager persona each is built from; shown by role name only. 2.5 keeps
 * the startup CTO only (PRD v2.5 Appendix A).
 */
export const INTERVIEWERS = ['startup-cto'] as const
export type Interviewer = (typeof INTERVIEWERS)[number]
/** One question of a mock interview, with the person's answer and the feedback on it once given. */
export interface MockTurn {
  question: string
  /** The job's requirement the question was made from, if any. */
  requirementId?: Id
  /** The confirmed achievement the question walks through, if one fits the requirement (#473). */
  recordId?: Id
  /** The person's own typed words. */
  answer?: string
  /** Up to three points, each checked: about the person (with its records) or general (no records). */
  feedback?: SentenceItem[]
  /** The feedback is CareerOS's fixed general points, because Claude couldn't answer. */
  fixed?: true
}

/** One part of a story (docs/specs/interviews.md): a sentence resting on records, or a blank the person fills. */
export interface StoryPart {
  /** The sentence, or the person's own words for a blank; empty while a blank is unfilled. */
  text: string
  /** The records it rests on; none for a blank or the person's own words. */
  facts: Id[]
  /** A part no record supports: the person writes it, never the coach. */
  blank?: true
}
/** An interview story built from the person's confirmed facts (#354). */
export interface Story {
  id: Id
  title: string
  /** What it answers, in the person's or the coach's words: "a conflict", "leading without authority". */
  theme: string
  parts: { situation: StoryPart; task: StoryPart; action: StoryPart; result: StoryPart }
  /** Every record its parts rest on. */
  recordIds: Id[]
  /** The saved jobs it was built for, if any. */
  targetIds: Id[]
  createdAt: string
  updatedAt: string
  rev?: number
}

/**
 * `bonus` is a set bonus, summed into first-year cash; `target-bonus` is a target (an executive offer's "target bonus",
 * #476), shown apart and never summed, since it isn't promised.
 */
export const OFFER_ITEM_KINDS = ['base', 'bonus', 'target-bonus', 'rsu', 'equity', 'sign-on', 'other'] as const
export const PAY_PERIODS = ['year', 'month', 'hour', 'once'] as const
/**
 * An RSU grant's vesting schedule (#509): the share of the grant in each of four years, from a fixed list, or `words`
 * (the person's own words in `vesting`), which code never splits by year.
 */
export const RSU_SCHEDULES = ['even', '5-15-40-40', '33-33-22-12', 'words'] as const
/** How often an RSU grant vests (#509). */
export const VEST_EVERY = ['month', 'quarter', 'half-year', 'year'] as const
/** One figure of an offer, as the person typed it (docs/specs/offers.md). Never a market figure. */
export interface OfferItem {
  kind: (typeof OFFER_ITEM_KINDS)[number]
  /** The person's own name for it; required for `other`. */
  label?: string
  /** The amount as a number; for an equity grant in shares, the number of shares or units. */
  amount: number
  /** A three-letter currency code; none for a grant in shares. */
  currency?: string
  period: (typeof PAY_PERIODS)[number]
  /** What it includes, in their words. */
  includes?: string
  /** For equity: the vesting and the cliff, in their words. */
  vesting?: string
  cliff?: string
  /** For equity (#476): the strike price and the share class, in their words ("USD 12.40", "Class B common"). */
  strike?: string
  shareClass?: string
  /**
   * For a target bonus (#509): the target as a percent of base pay, as typed. Code turns it into dollars from the base
   * pay each time; `amount` keeps the dollars worked out when it was saved.
   */
  percent?: number
  /** For an RSU grant (#509): its schedule; for `words`, the vesting is in `vesting`. `amount` is the grant's value. */
  schedule?: (typeof RSU_SCHEDULES)[number]
  /** For an RSU grant (#509): how often it vests. */
  every?: (typeof VEST_EVERY)[number]
  /** For a sign-on (#509): what is paid back if the person leaves, in their words. */
  payback?: string
}
/** An offer the person received, with the figures they typed (#358). */
export interface Offer {
  id: Id
  company: string
  role: string
  /** The saved job it is for, if any. */
  targetId?: Id
  items: OfferItem[]
  /** The level as the offer letter says it (#509), such as "L5" or "Senior II". Never compared across companies. */
  level?: string
  /** Refreshers in the person's own words (#509): shown as typed, never summed, since they aren't promised. */
  refreshers?: string
  /** An executive offer's terms (#476), each in the person's own words: shown as typed, never valued. */
  severance?: string
  changeOfControl?: string
  retention?: string
  createdAt: string
  updatedAt: string
  rev?: number
}

/**
 * The plans of a conversation deleted before plans were their own documents (PRD 6.7): the conversation's head under a
 * new id, with only the messages that hold a plan card and only those cards. Migration step `2-plans` moves their
 * plans into `plans`; nothing new is written here, and the documents stay readable until 3.0.
 */
export type KeptPlans = Conversation

/** A coach's voice preset (PRD v2.5 6.2). */
export const VOICE_PRESETS = ['warm', 'direct', 'peer', 'senior'] as const
/** What a coach may read (PRD v2.5 6.2). Never the `private` collection. */
export const COACH_READS = ['profile', 'jobs', 'network', 'learning', 'offers'] as const
export type CoachRead = (typeof COACH_READS)[number]
/**
 * The tool groups a coach may use (PRD v2.5 5.1): the names of `TOOL_GROUPS` in ai/tools/index.ts, which takes its
 * keys from here.
 */
export const COACH_TOOL_GROUPS = [
  'profile',
  'jobs',
  'fit',
  'resume',
  'interview',
  'network',
  'learn',
  'offers',
  'plans',
  'drafts',
  'browser'
] as const
export type CoachToolGroup = (typeof COACH_TOOL_GROUPS)[number]
/** When a coach runs on its own (PRD v2.5 9): daily, or weekly on a day (0 Sunday to 6 Saturday), at 'HH:MM'. */
type CoachSchedule = { every: 'daily'; time: string } | { every: 'weekly'; day: number; time: string }
/**
 * A coach (collection `coaches`, PRD v2.5 6.4): a built-in coach the person edited (`builtIn`, under its own id), or one
 * of their own. A built-in coach not edited has no document: its default comes from the Coaches feature.
 */
export interface Coach {
  id: CoachId
  builtIn?: true
  name: string
  /** What it's for, in one line: shown on the list and sent to Claude. */
  purpose: string
  voice: { preset: (typeof VOICE_PRESETS)[number]; words?: string }
  /** What it cares about and how it works, in the person's words; empty for a built-in coach's default. */
  charter: string
  toolGroups: CoachToolGroup[]
  reads: CoachRead[]
  /** Off, it isn't offered for a new conversation. The Career coach is always on. */
  enabled: boolean
  schedule?: CoachSchedule
  /** The host's scheduled task, once Claude has made it (PRD v2.5 9.2). */
  scheduledTaskId?: string
  /** Its first line in a conversation; its purpose when none. */
  hello?: string
  /** Up to three things to ask, sent as the person's own words, in an empty conversation with it. */
  starters?: string[]
  updatedAt: string
  rev?: number
}

/** The version of the data format; a backup file says which it was written in (docs/specs/model.md). */
export const SCHEMA_VERSION = 4

/**
 * Meta `schema`: which version the stored data is in and which migration steps have run on it (model/migrate.ts).
 * A store with data and no such document is schema 1.
 */
export interface SchemaDoc {
  id: 'schema'
  version: number
  /** The ids of the steps applied, in order. */
  steps: string[]
  history: { step: string; at: string }[]
}

/** A backup kept in the account (collection `backups`); its JSON is in `pages` documents of `backupPages`. */
export interface BackupHead {
  id: Id
  at: string
  /** The schema of the data it holds. */
  schema: number
  pages: number
}

/** Where a run is (docs/specs/model.md, Runs). `waiting` needs the person, for example to answer a question card. */
export const RUN_STATUSES = ['pending', 'running', 'waiting', 'paused', 'done', 'stopped', 'failed'] as const
export type RunStatus = (typeof RUN_STATUSES)[number]
/** A run in one of these has ended; one in any other is unfinished. */
export const ENDED: readonly RunStatus[] = ['done', 'stopped', 'failed']
export const STEP_STATUSES = ['pending', 'running', 'done', 'failed', 'skipped'] as const
type StepStatus = (typeof STEP_STATUSES)[number]
/**
 * What a step works on, kept small: a link, or where pasted text is (a message and the place of its block), never the
 * text itself.
 */
/** A step's input: a link to read, a pasted block of a message, or a mock interview's question (#355). */
type StepInput = { url: string } | { messageId: Id; block: number } | { messageId: Id; turn: number }
interface RunStep {
  /** The step's idempotency key, unique in its run: what it works on and what it does, e.g. `<hash>:readPosting@1`. */
  key: string
  status: StepStatus
  /** Dropped once the run ends (see `ended` in model/runs.ts). */
  input?: StepInput
  /** The documents the step made, by id (a job, a fit read). */
  resultIds: Id[]
  /** Why it failed: an AiErrorCode (runtime/types.ts) or another short code, never words for the person. */
  error?: string
}
/**
 * A multi-step workflow that can outlive one Claude call (decision A6), such as reading several pasted jobs. It keeps
 * each step's status, so a reload or a crash resumes it instead of starting again. Working state, never in a backup.
 */
export interface Run {
  id: Id
  /** Which workflow it is, and the version of that workflow it was started with. */
  workflow: string
  version: number
  status: RunStatus
  steps: RunStep[]
  /** How many steps are done, of `total`. */
  done: number
  total: number
  /** The conversation it was started from, where its cards go. */
  conversationId?: Id
  /** The tab running it and when that tab last said so. A lock older than RUNS.stale is taken as gone. */
  lock?: { tab: string; heartbeatAt: string }
  createdAt: string
  updatedAt: string
  /** How many times it was saved (model/repo.ts): a save checks it first, so two tabs can't both take a run. */
  rev?: number
}

/** What an activity entry records (docs/specs/model.md, Activity). */
export const ACTIVITY_KINDS = [
  'fact-confirmed',
  'fact-rejected',
  'fact-edited',
  'undo',
  'job-added',
  'job-removed',
  'job-status',
  'draft-copied',
  'plan-step-done',
  'plan-step-undone'
] as const
type ActivityKind = (typeof ACTIVITY_KINDS)[number]
/**
 * One thing the person did, for Done so far (PRD 11.1, "Counts"). Ids and fixed values only, never words from the
 * person or from Claude. Entries are only ever added.
 */
export interface Activity {
  at: string
  kind: ActivityKind
  /**
   * What it was done to. `part` is a plan step: a First-week item, or a learning plan's week by its place; or a learning
   * path's step by its id.
   */
  ref: { collection: 'records' | 'targets' | 'drafts' | 'plans' | 'learningPaths'; id: Id; part?: string }
  /** For `job-status`, the status before and after; for `undo`, `to` is what was put back (a review or a status). */
  from?: Status | Review
  to?: Status | Review
  /** Written by migration step `2-activity-seed` for what was already true. */
  seeded?: true
}
/**
 * The entries of one day (collection `activity`), id 'YYYY-MM-DD' (the UTC day of `at`). A day with more than a page of
 * entries goes on in 'YYYY-MM-DD:1', ':2' and so on.
 */
export interface ActivityDay {
  id: Id
  entries: Activity[]
  rev?: number
}

/** How one call to Claude ended (docs/specs/model.md, Diagnostics): `ok`, `schema` (an answer of the wrong shape) or the runtime's error code. */
export const DIAGNOSTIC_CODES = [
  'ok',
  'schema',
  'unavailable',
  'declined',
  'rate-limited',
  'too-long',
  'failed',
  'cancelled',
  /** A tool call refused because the turn holds pasted or fetched text (#331). */
  'refused'
] as const
export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[number]
/**
 * One call to Claude, for the diagnostics log in Settings (decision A8: no telemetry). Numbers, fixed names and codes
 * only: never prompt text, answer text or anything the person typed. Bytes stand in for tokens.
 */
export interface Diagnostic {
  at: string
  /** The task's name, a fixed name in code. */
  task: string
  version?: number
  tier: Tier
  /** 1 for the first try, 2 for the retry after a wrong shape. */
  attempt: number
  promptBytes: number
  /** The answer's size as JSON; 0 when there was none. */
  answerBytes: number
  ms: number
  code: DiagnosticCode
  /** Why Claude was unavailable or declined, when the runtime knows: a code from a fixed list, never words (#486). */
  reason?: AiReason
  /** The chat turn the call was part of, as the turn's start time in ms: a number, never text (#349). */
  turn?: number
}
/** The entries of one day (collection `diagnostics`), id 'YYYY-MM-DD' (the UTC day of `at`). Not in backups. */
export interface DiagnosticDay {
  id: Id
  entries: Diagnostic[]
  rev?: number
}
