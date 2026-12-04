import { buildStory } from '../../honesty/stories'
import { mockQuestions } from './mockInterview'
import { outreachJobs } from './outreach'
import { isAccepted, latestAccepted } from '../../domain/firstNinety'
import type {
  Block,
  CoachId,
  Contact,
  Conversation,
  Direction,
  Draft,
  DraftKind,
  EligibilityAnswer,
  FirstWeekItem,
  FitRead,
  Id,
  Message,
  Rec,
  ReplyId,
  SentenceItem,
  Target
} from '../../model/types'
import { currentRole } from '../../domain/profile'
import { coachOf, prepHandsOverTo } from './coaches'
import {
  ADD_RESUME_HOW,
  CONFIRM_LATER,
  CRISIS_REPLY,
  DIRECTION_INTRO,
  DISTRESS_REPLY,
  LONG_SEARCH_LINE,
  FOR_NOW,
  GOT_A_JOB,
  HOW_ARE_YOU,
  JUST_ASK,
  MOOD_ACK,
  PLAN_INTRO,
  FIRST_90_HANDOVER,
  FIRST_90_INTRO,
  FIRST_90_NOT_YET,
  ROLES_INTRO,
  ROLES_NONE,
  START_HELLO,
  PRIVACY_LINE,
  ENGLISH_ONLY,
  UPLOAD_WARNING,
  UPLOAD_WARNING_MILITARY,
  BREAK_OFFER,
  BRIDGE_OFFER_INTRO,
  CREDENTIAL_OFFER,
  CREDENTIAL_OFFER_HERE,
  ADD_BREAK_HOW,
  ADD_CREDENTIAL_HOW,
  ADD_CLEARANCE_HOW,
  CLEARANCE_OFFER,
  WORK_QUESTIONS_INTRO,
  RESUME_OFFER,
  SAMPLE_WHILE,
  KEPT_AS_MATERIAL,
  ADD_BY_HAND_LATER,
  NO_LINK,
  NOT_YET,
  THEN_WAY_IN,
  thisJobGap,
  PASTE_TEXT_INSTEAD,
  NO_POSTING,
  AFTER_THE_NOTE,
  FLAGS_INTRO,
  FOLLOW_INTRO,
  SCHOOL_INTRO,
  INFO_HOW,
  INFO_INTRO,
  NOBODY_THEN,
  NO_CONTACT_FOR_REFERRAL,
  NO_JOB_FOR_DRAFT,
  ONE_AT_A_TIME,
  TYPE_THE_NAME,
  WHO_INTRO,
  contactFromWords,
  contactKnown,
  referralFor,
  SAW_LINKS,
  NEEDS_JOBS,
  PLAN_KEEPS_SEARCH,
  RETHINK_HOW,
  RETHINK_ROLE,
  SKILL_ANYTIME,
  START_WITH_WORDS,
  STAY_NO_GAPS,
  NO_STORY_FACT,
  OUTREACH_NO_JOBS,
  STORY_INTRO,
  stayed,
  closestRole,
  closestWork,
  rethinkMost,
  stayTop,
  OPEN_LATER,
  PASTE_A_JOB,
  READ_STOPPED,
  SAW_LINK,
  SAW_POSTING,
  SAW_RESUME,
  SAW_TEXT,
  TALK_LATER,
  PITCH_INTRO,
  PITCH_NONE,
  PREP_INTRO,
  PREP_NO_JOB,
  ROUTES_INTRO,
  EXPLAIN_BREAK_INTRO,
  EXPLAIN_BREAK_SHAPE,
  EXPLAIN_BREAK_AFTER,
  PITCH_TEMPLATE_NOTE,
  yourRole
} from './copy'
import { asksForPitch, templatePitchDoc } from './pitch'
import { WHY_CAREEROS } from '../messages'
import { CAPABILITIES } from '../../workflows/capabilities'
import { contactAt, firstName, sameCompany, spellingsOf } from './drafts'
import { classifyPaste, linksIn } from './paste'
import { offerRoles, rolesToSuggest } from './facts'
import { rethinkTargets } from '../../domain/gaps'
import { asksAboutLearning, gapsAcross } from './skill'
import { longSearch, wellbeingOf } from './wellbeing'

/** The Getting started conversation, the first run (docs/specs/chat.md). There is only ever one. */
export const START_ID = 'conv_start'

/** What a coach turn may use: who is answering, the person's records as they are now, and the conversation so far. */
export interface EngineContext {
  coach: CoachId
  records: Rec[]
  conv?: Conversation | null
  /** Every saved job, its latest fit read and the answers about must-haves: what the Skill coach works from. */
  targets?: Map<Id, Target>
  fits?: Map<Id, FitRead>
  answers?: EligibilityAnswer[]
  /** The contacts the person added: the way in starts with one at the job's company. */
  contacts?: Contact[]
  /** The drafts the conversation's cards point at. */
  drafts?: Map<Id, Draft>
  /** The role the person wants and what they won't accept, once saved or skipped. Among gaps asked for equally, those from jobs like it lead. */
  direction?: Direction | null
  /** The person's welcome answer in Getting started (welcomeOf), read in every conversation. */
  welcome?: ReplyId | null
}

/** A new plan or draft, as a turn makes it: the screen saves it as its own document, and the card points at it. */
export type NewDoc =
  | {
      kind: 'new-plan'
      plan:
        | { kind: 'first-week'; targetIds: Id[]; done: FirstWeekItem[] }
        | {
            kind: 'learning'
            gap: string
            targetIds: Id[]
            done: number[]
            weeks?: number
            wording?: (string | null)[]
          }
    }
  | { kind: 'new-draft'; draft: Omit<Draft, 'id' | 'madeIn' | 'createdAt' | 'updatedAt' | 'rev'> }
/** A block of a coach's turn: one to store as it is, or a new plan or draft. */
export type OutBlock = Block | NewDoc

/** A read the screen runs through the existing resume path (the profile feature), never through the coach. */
export type ReadRequest = { kind: 'text'; text: string } | { kind: 'link'; url: string }

/** Jobs the screen reads exactly as the Jobs screen does: one link, several, or pasted posting text. */
export type JobRequest = { url: string } | { text: string }

/**
 * What the coach does next: say something (and then, perhaps, open another screen or put the person in the composer),
 * ask the screen to run a read, or open another screen.
 */
export type Turn =
  | { kind: 'say'; blocks: OutBlock[]; after?: { go: string } | { focus: 'composer' } }
  | { kind: 'read'; read: ReadRequest }
  | { kind: 'job'; jobs: JobRequest[] }
  | { kind: 'go'; hash: string }
  /** Another coach joins (a divider says so) and answers at once with these blocks. */
  | { kind: 'switch'; coach: CoachId; blocks: OutBlock[] }

/** How a read went, in the profile's own words, and the source it saved. */
export interface ReadResult {
  text: string | null
  sourceId?: Id
  stopped?: boolean
}

/**
 * Where coach turns come from. The coach runtime (PRD phase 0) is not built yet, so the only engine is the guided one
 * below. Sentences in what an engine returns are not checked yet: the store runs the claim check on every one before
 * it stores the message (docs/specs/chat.md).
 */
export interface CoachEngine {
  /** The coach's first message in a new conversation. */
  welcome(ctx: EngineContext): Block[]
  /** Up to three suggested messages above the composer. */
  suggestions(ctx: EngineContext): ReplyId[]
  /** The person sent a message. */
  answer(message: Message, ctx: EngineContext): Turn
  /** The person picked a reply or a suggestion; `about` is the message the reply was about, if any. */
  pick(reply: ReplyId, about: Message | undefined, ctx: EngineContext): Turn
  /** A coach joined the conversation. */
  joined(coach: CoachId, ctx: EngineContext): Block[]
  /** The person answered a Hand-over card: Switch to the coach it names, or Stay with this one. */
  handover(choice: 'switch' | 'stay', ctx: EngineContext, to?: CoachId): Turn
  /** A read the screen ran has finished: one or more coach messages. */
  afterRead(result: ReadResult, ctx: EngineContext): OutBlock[][]
}

const say = (...items: (string | SentenceItem)[]): Block => ({
  kind: 'sentences',
  items: items.map((i) => (typeof i === 'string' ? { text: i, facts: [] } : i)),
  leftOut: [],
  checkedAgainst: []
})
const replies = (options: ReplyId[], about?: Id): Block => ({ kind: 'replies', options, ...(about ? { about } : {}) })

const hasProfile = (records: Rec[]) => records.some((r) => r.prov.review !== 'rejected')

/** The welcome buttons (PRD 6.2), with no default, and "It's been hard". */
const MOODS = [
  'mood-laid-off',
  'mood-working',
  'mood-changing',
  'mood-returning',
  'mood-military',
  'mood-new',
  'mood-other',
  'mood-hard'
] as const
/** The welcome buttons from before 2.1, still read in conversations that have them. */
const OLD_MOODS = ['mood-searching', 'mood-skip'] as const
type Mood = (typeof MOODS)[number] | (typeof OLD_MOODS)[number]
const isMood = (r: ReplyId): r is Mood => ([...MOODS, ...OLD_MOODS] as readonly ReplyId[]).includes(r)

/** The resume offer for a welcome answer, with the upload warning before the first resume (PRD 6.2 step 3). */
const resumeOffer = (mood: Mood | null): Block[] => [
  say(mood === 'mood-military' ? UPLOAD_WARNING_MILITARY : UPLOAD_WARNING, RESUME_OFFER),
  replies(BEGIN)
]
const BEGIN: ReplyId[] = ['add-resume', 'see-sample', 'just-ask']

/**
 * After the welcome answer: a layoff gets the First-week plan, with "Add my resume" as one of its steps; everyone
 * else the resume offer.
 */
const afterWelcome = (mood: Mood | null, ack: string[]): Turn =>
  mood === 'mood-laid-off'
    ? { kind: 'say', blocks: [say(...ack, ENGLISH_ONLY, PLAN_INTRO), FIRST_WEEK_PLAN] }
    : { kind: 'say', blocks: [say(...ack, ENGLISH_ONLY), ...resumeOffer(mood)] }

const isStart = (conv?: Conversation | null) => conv?.id === START_ID
/** How the person said they are, from the reply they picked in Getting started. */
function moodOf(conv?: Conversation | null): Mood | null {
  for (const m of conv?.messages ?? [])
    for (const b of m.blocks) if (b.kind === 'replies' && b.picked && isMood(b.picked)) return b.picked
  return null
}
/** The welcome answer the person picked in Getting started, for the store to pass to other conversations. */
export const welcomeOf = (conv?: Conversation | null): ReplyId | null => moodOf(conv)
/** A new First-week plan, nothing ticked. */
const FIRST_WEEK_PLAN: NewDoc = { kind: 'new-plan', plan: { kind: 'first-week', targetIds: [], done: [] } }
const hasCard = (conv: Conversation | null | undefined, type: string) =>
  !!conv?.messages.some((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === type))

/** The routes that get the Bridge offer after Facts found (PRD 6.2 step 5). */
const BRIDGE_MOODS: (Mood | null)[] = ['mood-changing', 'mood-military', 'mood-returning']

/** True when the person has neither saved a role they want nor skipped the questions. */
const noDirection = (d?: Direction | null) => !d || (!d.wants.trim() && !d.skipped)

/** Roles that fit (PRD 6.2 step 6): the titles to aim for, from the person's facts. */
const rolesStep = (): OutBlock[] => [say(ROLES_INTRO), { kind: 'card', card: { type: 'roles' } }]

/**
 * What comes after the first resume read in Getting started: the plan for a layoff, the questions, the next job. For
 * changing fields, leaving the military and coming back after a break, the Bridge offer comes first, when the source
 * has a role to offer; the rest of the route follows it.
 */
function nextSteps(ctx: EngineContext, sourceId: Id): OutBlock[][] {
  const { conv, records } = ctx
  if (!isStart(conv) || hasCard(conv, 'direction')) return []
  // Roles that fit, for anyone with no direction yet whose facts give a title (#299); with none, the questions ask.
  const roles = noDirection(ctx.direction) && rolesToSuggest(records).length ? [rolesStep()] : []
  const rest = routeSteps(conv, roles)
  if (!BRIDGE_MOODS.includes(moodOf(conv)) || !offerRoles(records, sourceId).length) return rest
  const bridge = [say(BRIDGE_OFFER_INTRO), { kind: 'card', card: { type: 'bridge-offer', sourceId } } as Block]
  // Changing fields (#468): Roles that fit, then "what are you moving into?", come before the Bridge, so its words are
  // the new field's; the rest of the route follows it.
  if (moodOf(conv) === 'mood-changing' && noDirection(ctx.direction)) {
    const isDirection = (step: OutBlock[]) =>
      step.some((b) => 'kind' in b && b.kind === 'card' && b.card.type === 'direction')
    const direction = rest.find(isDirection)
    if (direction) {
      const after = rest.filter((st) => !isDirection(st) && !roles.includes(st))
      return [...roles, direction, bridge, ...after]
    }
  }
  return [bridge, ...rest]
}

/**
 * The steps of the person's route after the first read, in order. `roles` is the Roles that fit step, or nothing: it
 * comes just before the questions card, after the First-week plan for a layoff and before the clearance offer when
 * leaving the military.
 */
function routeSteps(conv: Conversation | null | undefined, roles: OutBlock[][]): OutBlock[][] {
  const direction = [say(DIRECTION_INTRO), { kind: 'card', card: { type: 'direction' } } as Block]
  const mood = moodOf(conv)
  const job = [say(GOT_A_JOB)]
  // A layoff gets the First-week plan before the resume in 2.1; an older conversation gets it here.
  if (mood === 'mood-laid-off')
    return hasCard(conv, 'first-week')
      ? [...roles, direction, job]
      : [[say(PLAN_INTRO), FIRST_WEEK_PLAN], ...roles, direction]
  // Changing fields: a licence or certification for the new field counts, in the person's own words (#442).
  // #468: the Credential card, with its status, is offered here, not only a link to Profile.
  if (mood === 'mood-changing')
    return [...roles, [say(CREDENTIAL_OFFER_HERE), replies(['add-credential'])], direction, job]
  // Leaving the military: then a clearance, as a credential in the person's own words.
  if (mood === 'mood-military') return [...roles, [say(CLEARANCE_OFFER), replies(['add-clearance'])], direction, job]
  // The ways back in are offered beside adding a break, never only after one is saved (#464).
  if (mood === 'mood-returning')
    return [[say(BREAK_OFFER), replies(['add-break', 'see-routes'])], ...roles, direction, job]
  // New graduate or new to the country: then work authorisation and sponsorship, asked once for every job (PRD 9.9).
  if (mood === 'mood-new')
    return [
      [say(CREDENTIAL_OFFER), replies(['open-profile'])],
      [say(WORK_QUESTIONS_INTRO), { kind: 'card', card: { type: 'work-questions' } }],
      ...roles,
      direction,
      job
    ]
  return [...roles, direction, job]
}

/**
 * The answer to "what should I learn?": the Gaps across jobs card, then sentences built by code. The one
 * about the person cites the record it names, so the claim check runs on it; the rest are general. With no saved jobs,
 * an honest note that it needs them.
 */
function gapsAnswer(ctx: EngineContext): Block[] {
  const targets = [...(ctx.targets?.values() ?? [])]
  if (!targets.length) return [say(NEEDS_JOBS)]
  const view = gapsAcross(targets, ctx.fits ?? new Map(), ctx.records, ctx.answers ?? [], ctx.direction)
  const out: Block[] = [{ kind: 'card', card: { type: 'gaps' } }]
  if (!view.gaps.length) return out
  const items: (string | SentenceItem)[] = []
  const near = view.gaps.map((g) => ctx.records.find((r) => r.id === g.relatedId)).find((r) => r)
  if (near?.kind === 'achievement') items.push({ text: closestWork(near.text), facts: [near.id] }, START_WITH_WORDS)
  else if (near?.kind === 'position')
    items.push({ text: closestRole(near.title, near.organization), facts: [near.id] }, START_WITH_WORDS)
  const rethink = view.gaps.find((g) => rethinkTargets(g, view.read))
  if (rethink) items.push({ text: rethinkMost(rethink.text), facts: [], posting: rethink.text })
  items.push(PLAN_KEEPS_SEARCH)
  out.push(say(...items))
  return out
}

/**
 * "What should I learn first?": in 2.0 one coach answers everything, so the Career coach answers with the gaps
 * across the person's jobs itself, with no hand-over (PRD 2.1 §6.6, #201).
 */
function learnTurn(ctx: EngineContext): Turn {
  return { kind: 'say', blocks: gapsAnswer(ctx) }
}

/**
 * A gap asked about from one job's fit read: that job's own first gap leads, then the gaps across every job, then the
 * next step on the way in, so the conversation stays on the job (design review item 17). Elsewhere it is learnTurn.
 * Old conversations that still hold a Hand-over card or a "Switch to the Skill coach" reply land here too.
 */
function toSkill(ctx: EngineContext): Turn {
  const topic = ctx.conv?.topic
  const id = topic?.kind === 'job' ? topic.targetId : undefined
  const target = id ? ctx.targets?.get(id) : undefined
  const fit = id ? ctx.fits?.get(id) : undefined
  const gap = fit?.gaps.map((g) => target?.requirements.find((r) => r.id === g)?.text).find(Boolean)
  if (!gap) return learnTurn(ctx)
  return {
    kind: 'say',
    blocks: [
      say({ text: thisJobGap(gap), facts: [], posting: gap }),
      ...gapsAnswer(ctx),
      say(THEN_WAY_IN),
      replies(['draft-note'])
    ]
  }
}

/** The person's own words in a message, without anything pasted. */
/**
 * True when the coach's last words before this message asked for a job ("Look at a job"): choosing that was the
 * person's choice to read, so the next posting they paste, type or drop is read at once (design decision 2).
 */
function askedForAJob(message: Message, conv?: Conversation | null): boolean {
  const msgs = conv?.messages ?? []
  const at = msgs.findIndex((m) => m.id === message.id)
  const before = (at < 0 ? msgs : msgs.slice(0, at)).filter((m) => m.from === 'coach').at(-1)
  return !!before?.blocks.some((b) => b.kind === 'sentences' && b.items.some((i) => i.text === PASTE_A_JOB))
}
/** Typed text long enough to be a posting rather than a question. */
const LOOKS_TYPED_POSTING = 200

const ownWords = (message: Message) => message.blocks.flatMap((b) => (b.kind === 'words' ? [b.text] : [])).join(' ')

/** The job this conversation is about, if it is a job's conversation and the job is still saved. */
const jobOf = (ctx: EngineContext) =>
  ctx.conv?.topic.kind === 'job' ? ctx.targets?.get(ctx.conv.topic.targetId) : undefined

/** A new draft for the job, resting on the records code chooses for its kind. */
function draftCard(kind: DraftKind, target: Target, ctx: EngineContext, contactId?: Id): NewDoc {
  return {
    kind: 'new-draft',
    draft: {
      ...CAPABILITIES.draftMessage.run({
        kind,
        targetId: target.id,
        contactId,
        records: ctx.records
      }),
      leftOut: []
    }
  }
}

/**
 * The way in (PRD principle 7), as a draft: a referral ask to a contact the person added at the company, else the "who
 * do you know?" note to their own network. `referral` is the person asking for the referral ask by name.
 */
function wayIn(ctx: EngineContext, referral = false): Turn {
  const t = jobOf(ctx)
  if (!t) return { kind: 'say', blocks: [say(NO_JOB_FOR_DRAFT)] }
  const at = contactAt(t, ctx.contacts ?? [], spellingsOf(ctx.records))
  if (at)
    return {
      kind: 'say',
      blocks: [say(referralFor(firstName(at.to.name))), draftCard('referral', t, ctx, at.contact?.id)]
    }
  // A new graduate or someone new to the country is offered the school note beside it (PRD principle 7, #308).
  const isNew = (moodOf(ctx.conv) ?? ctx.welcome) === 'mood-new'
  return {
    kind: 'say',
    blocks: [
      say(...(referral ? [NO_CONTACT_FOR_REFERRAL] : []), WHO_INTRO),
      draftCard('who', t, ctx),
      say(ONE_AT_A_TIME, AFTER_THE_NOTE),
      replies(['got-a-name', 'nobody-yet', ...(isNew ? (['draft-school'] as const) : [])])
    ]
  }
}

/** A draft of one kind for this conversation's job, with the coach's fixed words around it. */
function draftTurn(kind: 'informational' | 'follow-up' | 'school', ctx: EngineContext): Turn {
  const t = jobOf(ctx)
  if (!t) return { kind: 'say', blocks: [say(NO_JOB_FOR_DRAFT)] }
  if (kind === 'school') return { kind: 'say', blocks: [say(SCHOOL_INTRO), draftCard(kind, t, ctx)] }
  if (kind === 'informational')
    return { kind: 'say', blocks: [say(INFO_INTRO), draftCard(kind, t, ctx), say(INFO_HOW)] }
  return { kind: 'say', blocks: [say(FOLLOW_INTRO), draftCard(kind, t, ctx)] }
}

/** The person named someone in their own words: a Contact card to save them, unless they are saved already. */
function contactTurn(words: string, ctx: EngineContext): Turn | null {
  const named = CAPABILITIES.proposeContact.run({ words })
  if (!named) return null
  const spellings = spellingsOf(ctx.records)
  const known = (ctx.contacts ?? []).find(
    (c) => c.name.toLowerCase() === named.name.toLowerCase() && sameCompany(c.company, named.company, spellings)
  )
  if (known) {
    const t = jobOf(ctx)
    const here = t && sameCompany(t.company, known.company, spellings)
    return {
      kind: 'say',
      blocks: [say(contactKnown(known.name, known.company)), ...(here ? [replies(['draft-referral'])] : [])]
    }
  }
  return {
    kind: 'say',
    blocks: [say(contactFromWords(named.name, named.company)), { kind: 'card', card: { type: 'contact', ...named } }]
  }
}

/** "Tell me about yourself" (#337): the pitch by code from confirmed facts, or how to get one. */
function pitchTurn(ctx: EngineContext): Turn {
  const doc = templatePitchDoc(ctx.records, ctx.direction ?? null, jobOf(ctx))
  return doc
    ? { kind: 'say', blocks: [say(PITCH_INTRO), doc, say(PITCH_TEMPLATE_NOTE)] }
    : { kind: 'say', blocks: [say(PITCH_NONE), replies(['open-profile'])] }
}

/** Returners (#339): asking how to explain a break, and asking about ways back in. */
const ASKS_EXPLAIN_BREAK =
  /\b(?:explain|talk about|account for|cover|answer questions about)\b[^.?!]{0,40}\b(?:break|gap|time (?:off|away))\b/i
const ASKS_ROUTES =
  /\b(?:returnships?|return(?:er)?[- ]to[- ]work|returner programmes?|ways? back (?:in|to work)|part[- ]time (?:work|jobs?|roles?)|contract (?:work|jobs?|roles?))\b/i
/** Asking for an interview story (#354). */
const ASKS_STORY =
  /\b(?:build|make|write|give|need|want|help me (?:with|build))\b[^.?!]{0,30}\bstor(?:y|ies)\b|\btell me about a time\b/i
/** A story's theme from the person's words: what follows "about" or "for", or the words themselves. */
const themeOf = (words: string) =>
  (/\b(?:about|for|on)\s+(.+?)[.?!]*$/i.exec(words)?.[1] ?? words).replace(/^(?:a|an|the)\s+time\s+/i, '').trim()
/** A story built by code from the confirmed facts (#354), as an unsaved Story card; an honest line when none fits. */
const storyTurn = (words: string, ctx: EngineContext): Turn => {
  const job = ctx.conv?.topic.kind === 'job' ? [ctx.conv.topic.targetId] : []
  const draft = buildStory(themeOf(words), ctx.records, { targetIds: job })
  if (!draft) return { kind: 'say', blocks: [say(NO_STORY_FACT)] }
  return { kind: 'say', blocks: [say(STORY_INTRO), { kind: 'card', card: { type: 'story', draft } }] }
}
/** Comparing offers (#358): the comparison and a form to add one. */
const ASKS_OFFERS =
  /\bcompar(?:e|ing) (?:my |the |these |two )?offers?\b|\b(?:got|have|received|had) (?:an |two |a few |some |a second )?(?:job )?offers?\b/i
/** Asking for an outreach plan (#357). */
const ASKS_OUTREACH =
  /\boutreach plan\b|\bwho should i (?:ask|reach out to|contact)\b|\bhow do i reach (?:people|someone)\b/i
/** The outreach plan by code (#357): the saved jobs still to apply for, newest first. */
const outreachTurn = (ctx: EngineContext): Turn => {
  const ids = outreachJobs([...(ctx.targets?.values() ?? [])]).map((t) => t.id)
  return ids.length
    ? { kind: 'say', blocks: [{ kind: 'card', card: { type: 'outreach', targetIds: ids } }] }
    : { kind: 'say', blocks: [say(OUTREACH_NO_JOBS)] }
}
/** Asking about the first 90 days in a new job (#361). */
const ASKS_FIRST_90 =
  /\bfirst (?:90|ninety) days\b|\bfirst three months\b|\bstart(?:ing)? (?:my|the|a) new job\b|\bonboarding plan\b/i
/**
 * The First 90 days card (#361), only for a job the person accepted: this conversation's job, or in a topic
 * conversation the one accepted most recently. The Offer coach hands it to the Career coach, who leads it.
 */
const firstNinetyTurn = (ctx: EngineContext): Turn => {
  if (ctx.coach === 'offer')
    return { kind: 'say', blocks: [say(FIRST_90_HANDOVER), { kind: 'card', card: { type: 'handover', to: 'career' } }] }
  const t = ctx.conv?.topic.kind === 'job' ? jobOf(ctx) : latestAccepted(ctx.targets?.values() ?? [])
  if (!isAccepted(t)) return { kind: 'say', blocks: [say(FIRST_90_NOT_YET)] }
  return { kind: 'say', blocks: [say(FIRST_90_INTRO), { kind: 'card', card: { type: 'first-90', targetId: t.id } }] }
}
/** Asking for a mock interview (#355), or for one job's interview prep (#356). */
const ASKS_MOCK = /\bmock interview\b|\bpractis(?:e|ing) (?:an |my |the )?interview\b|\binterview me\b/i
const ASKS_INTERVIEW_PREP =
  /\binterview prep\b|\bprep(?:are)? (?:me )?for (?:the |my |this )?interview\b|\bwhat will they ask\b|\bsystem design round\b/i
/** A mock interview for this conversation's job, or a general one (#355). */
const mockTurn = (ctx: EngineContext): Turn => {
  const t = jobOf(ctx)
  return {
    kind: 'say',
    blocks: [
      {
        kind: 'card',
        card: {
          type: 'mock',
          interviewer: 'startup-cto',
          ...(t ? { targetId: t.id } : {}),
          turns: mockQuestions(t, ctx.records, 'startup-cto')
        }
      }
    ]
  }
}
/** Prep for this conversation's job (#356); one job at a time, so a topic conversation is asked to open one. */
const interviewPrepTurn = (ctx: EngineContext): Turn => {
  const t = jobOf(ctx)
  if (!t) return { kind: 'say', blocks: [say(PREP_NO_JOB)] }
  // Then the Networking coach, to find someone who knows how they interview (#477).
  const to = prepHandsOverTo(ctx.coach)
  return {
    kind: 'say',
    blocks: [
      { kind: 'card', card: { type: 'interview-prep', targetId: t.id } },
      ...(to ? [{ kind: 'card' as const, card: { type: 'handover' as const, to } }] : [])
    ]
  }
}
/** The routes back in (#339), drawn by code in fixed words for the US. */
const routesTurn = (): Turn => ({
  kind: 'say',
  blocks: [say(ROUTES_INTRO), { kind: 'card', card: { type: 'routes' } }]
})
/** Help to word the person's own explanation of a break: blanks to fill, never a reason from the coach. */
const explainBreakTurn = (): Turn => ({
  kind: 'say',
  blocks: [say(EXPLAIN_BREAK_INTRO, EXPLAIN_BREAK_SHAPE, EXPLAIN_BREAK_AFTER), replies(['add-break', 'see-routes'])]
})

/** A recruiter screen coming up (#338). */
const ASKS_SCREEN =
  /\b(?:recruiter (?:screen|call)|phone screen|screening (?:call|interview)|(?:prep|prepare) (?:for )?(?:the |a )?(?:screen|recruiter))\b/i

/**
 * Screen prep for this conversation's job (#338): the card with the lines code fills from the person's answers and the
 * fixed general questions. Claude writes the job's own questions instead when chat is on (the store).
 */
function prepTurn(ctx: EngineContext): Turn {
  const t = jobOf(ctx)
  if (!t) return { kind: 'say', blocks: [say(PREP_NO_JOB), replies(['look-at-job'])] }
  return {
    kind: 'say',
    blocks: [say(PREP_INTRO), { kind: 'card', card: { type: 'screen-prep', targetId: t.id, questions: [] } }]
  }
}

// The person asking what a recruiter will notice in their dates.
const ASKS_FLAGS =
  /\b(?:red flags?|(?:employment|career|work) gaps?|gaps? (?:in|on) my (?:resume|cv|work history)|what (?:will|would|do) (?:a )?recruiters? (?:notice|see|ask)|short (?:jobs|stints|tenures?))\b/i
const flagsTurn = (): Turn => ({
  kind: 'say',
  blocks: [say(FLAGS_INTRO), { kind: 'card', card: { type: 'flags', notes: [] } }]
})

/**
 * The guided engine: every coach message is built by code from the fixed templates in copy.ts and the person's
 * records, never from free text. An open question gets an honest reply that the coaches can't answer those yet.
 */
export const guidedEngine: CoachEngine = {
  welcome(ctx) {
    const { coach, records, conv } = ctx
    if (isStart(conv)) return [say(START_HELLO, WHY_CAREEROS, PRIVACY_LINE, HOW_ARE_YOU), replies([...MOODS])]
    const role = currentRole(records)
    const mine = role ? [{ text: yourRole(role.title, role.organization), facts: [role.id] }] : []
    // The 2.1 coaches say what they help with; their starter prompts sit above the box (#352).
    return coach === 'career' ? [say(coachOf(coach).hello, ...mine, FOR_NOW)] : [say(coachOf(coach).hello, ...mine)]
  },

  suggestions({ records }) {
    const add: ReplyId[] = ['add-resume', 'look-at-job', 'what-can-you-do']
    return hasProfile(records) ? add.slice(1) : add
  },

  answer(message, ctx) {
    // Wellbeing comes before anything else (PRD 9.6). A crisis gets the support lines and no job task in that reply,
    // every time, even when the card has already been shown in this conversation.
    const feeling = wellbeingOf(ownWords(message))
    if (feeling === 'crisis')
      return { kind: 'say', blocks: [say(CRISIS_REPLY), { kind: 'card', card: { type: 'wellbeing' } }] }
    // A long search gets its own first line before the acknowledgement.
    const long = longSearch(ownWords(message)) ? [LONG_SEARCH_LINE] : []
    const first = feeling === 'distress' ? [say(...long, DISTRESS_REPLY)] : []
    const paste = message.blocks.find((b) => b.kind === 'pasted')
    // After "Look at a job": text that isn't a link is the job, read now. A link still waits for its button.
    if (askedForAJob(message, ctx.conv)) {
      const text = paste?.kind === 'pasted' && paste.as === 'text' ? paste.text : ownWords(message)
      if (text && (paste?.kind === 'pasted' ? classifyPaste(text) !== 'links' : text.length >= LOOKS_TYPED_POSTING))
        return { kind: 'job', jobs: [{ text }] }
    }
    if (paste?.kind === 'pasted') {
      const kind = paste.as === 'link' ? 'link' : classifyPaste(paste.text)
      const blocks =
        kind === 'link'
          ? [say(SAW_LINK), replies(['read-job', 'read-page', 'just-talk'], message.id)]
          : kind === 'links'
            ? [say(SAW_LINKS(linksIn(paste.text).length)), replies(['read-jobs', 'just-talk'], message.id)]
            : kind === 'posting'
              ? [say(SAW_POSTING), replies(['read-as-job', 'just-talk'], message.id)]
              : kind === 'resume'
                ? [say(SAW_RESUME), replies(['add-to-profile', 'just-talk'], message.id)]
                : [say(SAW_TEXT, TALK_LATER), replies(['what-can-you-do'])]
      return { kind: 'say', blocks: [...first, ...blocks] }
    }
    // Distress gets the acknowledgement and a smaller step, never a push to do more.
    // The support lines are one press away, never pushed (PRD 9.6).
    if (feeling === 'distress') return { kind: 'say', blocks: [...first, replies(['show-lines'])] }
    // A fixed phrase asking what to learn; nothing else in free text is understood yet.
    if (asksAboutLearning(ownWords(message))) return learnTurn(ctx)
    // Someone the person named, in their own words only: never from anything pasted.
    const contact = contactTurn(ownWords(message), ctx)
    if (contact) return contact
    if (ASKS_EXPLAIN_BREAK.test(ownWords(message))) return explainBreakTurn()
    if (ASKS_ROUTES.test(ownWords(message))) return routesTurn()
    if (ASKS_STORY.test(ownWords(message))) return storyTurn(ownWords(message), ctx)
    if (ASKS_MOCK.test(ownWords(message))) return mockTurn(ctx)
    if (ASKS_FIRST_90.test(ownWords(message))) return firstNinetyTurn(ctx)
    if (ASKS_OUTREACH.test(ownWords(message))) return outreachTurn(ctx)
    if (ASKS_OFFERS.test(ownWords(message)))
      return {
        kind: 'say',
        blocks: [
          { kind: 'card', card: { type: 'offers' } },
          { kind: 'card', card: { type: 'offer-form' } }
        ]
      }
    if (ASKS_INTERVIEW_PREP.test(ownWords(message))) return interviewPrepTurn(ctx)
    if (ASKS_FLAGS.test(ownWords(message))) return flagsTurn()
    if (asksForPitch(ownWords(message))) return pitchTurn(ctx)
    if (ASKS_SCREEN.test(ownWords(message))) return prepTurn(ctx)
    return {
      kind: 'say',
      blocks: [say(NOT_YET, FOR_NOW), replies(guidedEngine.suggestions(ctx))]
    }
  },

  pick(reply, about, ctx) {
    const pasted = about?.blocks.find((b) => b.kind === 'pasted')
    // A 2.1 welcome answer: an acknowledgement, then the next step. Older answers go to the resume.
    if (isMood(reply))
      return (OLD_MOODS as readonly ReplyId[]).includes(reply)
        ? { kind: 'say', blocks: [say(MOOD_ACK[reply], RESUME_OFFER), replies(BEGIN)] }
        : afterWelcome(reply, [MOOD_ACK[reply]])
    switch (reply) {
      case 'show-lines':
        return { kind: 'say', blocks: [{ kind: 'card', card: { type: 'wellbeing' } }] }
      case 'add-credential':
        return { kind: 'say', blocks: [say(ADD_CREDENTIAL_HOW), { kind: 'card', card: { type: 'credential' } }] }
      case 'my-pitch':
        return pitchTurn(ctx)
      case 'screen-prep':
        return prepTurn(ctx)
      case 'see-routes':
        return routesTurn()
      case 'explain-break':
        return explainBreakTurn()
      case 'add-clearance':
        return {
          kind: 'say',
          blocks: [say(ADD_CLEARANCE_HOW), { kind: 'card', card: { type: 'credential', credType: 'clearance' } }]
        }
      case 'add-break':
        return { kind: 'say', blocks: [say(ADD_BREAK_HOW), { kind: 'card', card: { type: 'career-break' } }] }
      case 'see-sample':
        return {
          kind: 'say',
          blocks: [say(SAMPLE_WHILE), replies(['add-resume', 'just-ask'])],
          after: { go: '#/sample' }
        }
      case 'just-ask':
        return { kind: 'say', blocks: [say(JUST_ASK)], after: { focus: 'composer' } }
      case 'add-resume':
        return { kind: 'say', blocks: [say(ADD_RESUME_HOW)] }
      case 'look-at-job':
        return { kind: 'say', blocks: [say(PASTE_A_JOB)] }
      case 'what-can-you-do':
        return {
          kind: 'say',
          blocks: [
            say(coachOf(ctx.coach).hello, FOR_NOW, OPEN_LATER),
            replies(['look-at-job', 'add-resume', 'shortlist', 'learn-first', 'skill-map', 'see-flags', 'roles-fit'])
          ]
        }
      case 'read-job':
        return pasted?.kind === 'pasted' && pasted.as === 'link'
          ? { kind: 'job', jobs: [{ url: pasted.text }] }
          : { kind: 'say', blocks: [say(NO_LINK)] }
      case 'read-jobs': {
        const jobs = pasted?.kind === 'pasted' ? CAPABILITIES.batchRead.run({ text: pasted.text }).jobs : []
        return jobs.length ? { kind: 'job', jobs } : { kind: 'say', blocks: [say(NO_LINK)] }
      }
      case 'try-again':
        // The same read again, from the message the person pasted.
        if (pasted?.kind === 'pasted')
          return pasted.as === 'link'
            ? { kind: 'job', jobs: [{ url: pasted.text }] }
            : { kind: 'job', jobs: [{ text: pasted.text }] }
        return { kind: 'say', blocks: [say(NO_POSTING)] }
      case 'paste-instead':
        return { kind: 'say', blocks: [say(PASTE_TEXT_INSTEAD)], after: { focus: 'composer' } }
      case 'read-as-job':
        return pasted?.kind === 'pasted' && pasted.as === 'text'
          ? { kind: 'job', jobs: [{ text: pasted.text }] }
          : { kind: 'say', blocks: [say(NO_POSTING)] }
      case 'draft-note':
        return wayIn(ctx)
      case 'draft-referral':
        return wayIn(ctx, true)
      case 'got-a-name':
        return { kind: 'say', blocks: [say(TYPE_THE_NAME)], after: { focus: 'composer' } }
      case 'nobody-yet':
        return { kind: 'say', blocks: [say(NOBODY_THEN), replies(['draft-informational'])] }
      case 'draft-informational':
        return draftTurn('informational', ctx)
      case 'draft-follow-up':
        return draftTurn('follow-up', ctx)
      case 'draft-school':
        return draftTurn('school', ctx)
      case 'see-flags':
        return flagsTurn()
      case 'roles-fit':
        // With no title to suggest, the questions card asks for the role instead.
        return rolesToSuggest(ctx.records).length
          ? { kind: 'say', blocks: rolesStep() }
          : { kind: 'say', blocks: [say(ROLES_NONE), { kind: 'card', card: { type: 'direction' } }] }
      case 'ask-skill-gap':
      case 'to-skill':
        return toSkill(ctx)
      case 'learn-first':
        return learnTurn(ctx)
      case 'skill-map':
        return { kind: 'say', blocks: [{ kind: 'card', card: { type: 'skill-map' } }] }
      case 'shortlist':
        return { kind: 'say', blocks: [{ kind: 'card', card: { type: 'shortlist' } }] }
      case 'rethink-targets':
        return {
          kind: 'say',
          blocks: [
            say(RETHINK_ROLE, RETHINK_HOW),
            { kind: 'card', card: { type: 'direction' } },
            replies(['open-jobs'])
          ]
        }
      case 'read-page':
        return pasted?.kind === 'pasted' && pasted.as === 'link'
          ? { kind: 'read', read: { kind: 'link', url: pasted.text } }
          : { kind: 'say', blocks: [say(NO_LINK)] }
      case 'add-to-profile':
        return pasted?.kind === 'pasted'
          ? { kind: 'read', read: { kind: 'text', text: pasted.text } }
          : { kind: 'say', blocks: [say(ADD_RESUME_HOW)] }
      case 'just-talk':
        return { kind: 'say', blocks: [say(TALK_LATER, KEPT_AS_MATERIAL), replies(['what-can-you-do'])] }
      case 'open-profile':
        return { kind: 'go', hash: '#/profile' }
      case 'open-jobs':
        return { kind: 'go', hash: '#/targets' }
    }
  },

  joined(coach) {
    return [{ kind: 'divider', coach }, say(coachOf(coach).hello)]
  },

  handover(choice, ctx, to = 'skill') {
    // A 2.0 card to the Skill coach still answers as it did; Switch to any other coach is the store's (#352).
    if (choice === 'switch') return toSkill(ctx)
    if (to !== 'skill') return { kind: 'say', blocks: [say(stayed(coachOf(ctx.coach).name))] }
    // Stay: a short answer in the Career coach's own words, so the person never hits a dead end.
    const targets = [...(ctx.targets?.values() ?? [])]
    const top = gapsAcross(targets, ctx.fits ?? new Map(), ctx.records, ctx.answers ?? [], ctx.direction).gaps[0]
    return {
      kind: 'say',
      blocks: [
        say(top ? { text: stayTop(top.text), facts: [], posting: top.text } : STAY_NO_GAPS, SKILL_ANYTIME),
        replies(['to-skill'])
      ]
    }
  },

  afterRead(result, ctx) {
    const { conv } = ctx
    if (result.stopped) return [[say(READ_STOPPED)]]
    if (!result.sourceId) {
      // Nothing was saved: the profile's own words say why, and in Getting started Profile is where to add by hand.
      const why = result.text ?? READ_STOPPED
      return [isStart(conv) ? [say(why, ADD_BY_HAND_LATER), replies(['open-profile'])] : [say(why)]]
    }
    const found: Block[] = [
      ...(result.text ? [say(result.text, CONFIRM_LATER)] : [say(CONFIRM_LATER)]),
      { kind: 'card', card: { type: 'facts', sourceId: result.sourceId } }
    ]
    return [found, ...nextSteps(ctx, result.sourceId)]
  }
}
