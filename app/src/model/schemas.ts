import { z } from 'zod'
import {
  COACH_LIMITS,
  CONTACT_LIMITS,
  INBOX_LIMITS,
  LEARN_LIMITS,
  MAX_EVENTS,
  MAX_INBOX,
  MAX_INTERACTIONS,
  MAX_LEARN_LOG,
  MAX_LEARNING_PATHS,
  NETWORK_LIMITS
} from '../runtime/limits'
import { AI_REASONS } from '../runtime/types'
import {
  ACTIVITY_KINDS,
  DIAGNOSTIC_CODES,
  ALIAS_KINDS,
  EVENT_GOING,
  EVENT_KINDS,
  INTERACTION_KINDS,
  BREAK_LABELS,
  CODE_STEPS,
  COACH_READS,
  COACH_TOOL_GROUPS,
  CONTACT_STEPS,
  DUE_KINDS,
  FIRST_WEEK_ITEMS,
  INBOX_VIA,
  INTERVIEWERS,
  MAX_NEXT_STEPS,
  MAX_PROMPT,
  MAX_OWN_WORDS,
  NEXT_ACTION_NAMES,
  OFFER_ITEM_KINDS,
  RSU_SCHEDULES,
  VEST_EVERY,
  PAY_PERIODS,
  RELATIONSHIPS,
  RESOURCE_FROM,
  RUN_STATUSES,
  SCHEMA_VERSION,
  STEP_STATUSES,
  VOICE_PRESETS,
  WARMTHS,
  isBuiltInCoach,
  type Interviewer
} from './types'

const str = z.string()
const opt = z.string().optional()
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
/** 'HH:MM', 24-hour. */
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const review = z.enum(['unreviewed', 'confirmed', 'rejected'])
/** The task that made a document (model/types.ts `Generated`); missing on what was added by hand and on older documents. */
const gen = z
  .object({ task: str, version: z.number().int().min(1), tier: z.enum(['quick', 'default', 'complex']), at: str })
  .optional()
const prov = z.object({
  sourceId: str,
  quote: str,
  review,
  changed: z.boolean().optional(),
  anchor: opt,
  gen,
  reviewedAt: opt
})
/** A document's save count (model/repo.ts); older documents have none. */
const rev = z.number().int().min(0).optional()
const base = { id: str, prov, updatedAt: str, rev }

export const SourceSchema = z.object({
  id: str,
  kind: z.enum(['resume', 'linkedin', 'link', 'typed', 'posting']),
  name: str,
  url: opt,
  text: str,
  addedAt: str,
  rev
})

/** Other spellings of a name, typed by the person (PRD 6.5). */
const aliases = z.array(str).max(10).optional()

export const RecSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('person'), name: str, headline: opt, email: opt, phone: opt, location: opt }),
  z.object({
    ...base,
    kind: z.literal('position'),
    organization: str,
    title: str,
    start: opt,
    end: opt,
    location: opt,
    plainTitle: opt,
    aliases
  }),
  z.object({ ...base, kind: z.literal('education'), school: str, degree: opt, field: opt, end: opt, aliases }),
  z.object({
    ...base,
    kind: z.literal('credential'),
    name: str,
    issuer: opt,
    issued: opt,
    region: opt,
    status: z.enum(['active', 'in-progress', 'lapsed', 'expired', 'eligible', 'applied', 'assessed']).optional(),
    type: z.enum(['licence', 'certification', 'clearance', 'recognition']).optional(),
    aliases
  }),
  z.object({ ...base, kind: z.literal('skill'), name: str, aliases }),
  z.object({ ...base, kind: z.literal('link'), label: str, url: str }),
  z.object({
    ...base,
    kind: z.literal('achievement'),
    positionId: opt,
    text: str,
    numbers: z.array(str),
    bridgeOf: opt
  })
])

const RequirementSchema = z.object({
  id: str,
  text: str,
  tier: z.enum(['gate', 'core', 'listed', 'boilerplate']),
  quote: str
})

const status = z.enum([
  'To apply',
  'Applied',
  'Recruiter screen',
  'Interviewing',
  'Offer',
  'Accepted',
  'Declined',
  'Rejected',
  'Withdrawn',
  'Skipped'
])
export const TargetSchema = z.object({
  id: str,
  sourceId: str,
  url: opt,
  company: str,
  role: str,
  location: opt,
  pay: opt,
  postedOn: opt,
  requirements: z.array(RequirementSchema),
  knockouts: z.array(str),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  tierSetBy: z.enum(['app', 'person']),
  reason: str,
  nextStep: str,
  nextStepBy: z.enum(['app', 'person']).optional(),
  status,
  statusSince: day.optional(),
  dueOn: day.optional(),
  contact: opt,
  addedAt: str,
  gen,
  rev
})

export const FitReadSchema = z.object({
  id: str,
  targetId: str,
  items: z.array(
    z.object({
      requirementId: str,
      result: z.enum(['met', 'partly', 'transferable', 'new']),
      recordIds: z.array(str),
      note: str
    })
  ),
  gaps: z.array(str),
  verdict: z.enum(['apply', 'apply-with-referral', 'skip']),
  reason: str,
  createdAt: str,
  baseVerdict: z.enum(['apply', 'apply-with-referral', 'skip']).optional(),
  baseReason: str.optional(),
  asks: z.array(str).optional(),
  gen,
  rev
})

const GATE_KINDS = [
  'work-authorization',
  'relocation',
  'onsite',
  'location',
  'travel',
  'clearance',
  'licence',
  'language',
  'notice',
  'sponsorship',
  'degree',
  'years',
  'other'
] as const
export const EligibilitySchema = z.object({
  answers: z.array(
    z.object({
      key: str,
      kind: z.enum(GATE_KINDS),
      asked: str,
      answer: z.enum(['yes', 'no', 'with-adjustments', 'with-sponsorship', 'not-sure']),
      roles: z.array(str).optional(),
      updatedAt: str
    })
  ),
  rev
})

const ResumeLineSchema = z.object({
  id: str,
  section: z.enum(['summary', 'experience', 'skills', 'education', 'credentials']),
  positionId: opt,
  text: str,
  restsOn: z.array(str),
  needsConfirm: z.boolean()
})

export const LeaveOutSchema = z.object({ records: z.array(str), dates: z.array(str), foldFrom: opt })

const ResumeDocSchema = z.object({
  id: str,
  targetId: str,
  lines: z.array(ResumeLineSchema),
  createdAt: str,
  leaveOut: LeaveOutSchema.optional(),
  gen,
  rev
})

export const DirectionSchema = z.object({ wants: str, limits: str, skipped: z.boolean(), rev })

const LinkedInSnapshotSchema = z.object({
  headline: str,
  about: str,
  positions: z.array(z.object({ recordId: str.optional(), title: str, organization: str, description: str })),
  takenAt: str,
  sourceId: str,
  rev
})
const LinkedInEditsSchema = z.object({
  edits: z.array(z.object({ field: str, proposed: str, restsOn: z.array(str) })),
  createdAt: str,
  takenAt: str,
  gen,
  rev
})

/** A contact's fields, within the limits in runtime/limits.ts. */
const contactFields = {
  name: z.string().min(1).max(CONTACT_LIMITS.name),
  company: z.string().min(1).max(CONTACT_LIMITS.company),
  role: z.string().max(CONTACT_LIMITS.role).optional(),
  how: z.string().max(CONTACT_LIMITS.how).optional(),
  note: z.string().max(CONTACT_LIMITS.note).optional()
}
export const CareerBreakSchema = z.object({
  id: str,
  start: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/),
  end: z
    .string()
    .regex(/^(\d{4}(-(0[1-9]|1[0-2]))?|present)$/)
    .optional(),
  label: z.enum(BREAK_LABELS),
  reason: z.string().max(2000).optional(),
  addedAt: str,
  updatedAt: str,
  rev
})
const StoryPartSchema = z.object({
  text: z.string().max(1200),
  facts: z.array(str).max(10),
  blank: z.literal(true).optional()
})
const StorySchema = z.object({
  id: str,
  title: z.string().min(1).max(160),
  theme: z.string().max(160),
  parts: z.object({
    situation: StoryPartSchema,
    task: StoryPartSchema,
    action: StoryPartSchema,
    result: StoryPartSchema
  }),
  recordIds: z.array(str).max(20),
  targetIds: z.array(str).max(20),
  createdAt: str,
  updatedAt: str,
  rev
})
const OfferItemSchema = z.object({
  kind: z.enum(OFFER_ITEM_KINDS),
  label: z.string().max(80).optional(),
  amount: z.number().finite().nonnegative(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  period: z.enum(PAY_PERIODS),
  includes: z.string().max(200).optional(),
  vesting: z.string().max(120).optional(),
  cliff: z.string().max(80).optional(),
  strike: z.string().max(80).optional(),
  shareClass: z.string().max(80).optional(),
  percent: z.number().finite().nonnegative().max(1000).optional(),
  schedule: z.enum(RSU_SCHEDULES).optional(),
  every: z.enum(VEST_EVERY).optional(),
  payback: z.string().max(200).optional()
})
const OfferSchema = z.object({
  id: str,
  company: z.string().min(1).max(120),
  role: z.string().max(160),
  targetId: str.optional(),
  items: z.array(OfferItemSchema).min(1).max(20),
  level: z.string().max(40).optional(),
  refreshers: z.string().max(200).optional(),
  severance: z.string().max(400).optional(),
  changeOfControl: z.string().max(400).optional(),
  retention: z.string().max(400).optional(),
  createdAt: str,
  updatedAt: str,
  rev
})
export const ContactSchema = z.object({
  id: str,
  ...contactFields,
  quote: z.string().max(MAX_OWN_WORDS).optional(),
  // The network fields (PRD v2.5 7.1), each optional: a contact from before 2.5 has none.
  relationship: z.enum(RELATIONSHIPS).optional(),
  warmth: z.enum(WARMTHS).optional(),
  lastContact: day.optional(),
  nextStep: z.object({ text: z.string().min(1).max(NETWORK_LIMITS.nextStep), due: day.optional() }).optional(),
  targetIds: z.array(str).max(NETWORK_LIMITS.linkedJobs).optional(),
  tags: z.array(z.string().min(1).max(NETWORK_LIMITS.tag)).max(NETWORK_LIMITS.tags).optional(),
  addedAt: str,
  updatedAt: str,
  rev
})
/** A line of the network log (PRD v2.5 7.2). */
export const InteractionSchema = z.object({
  id: str,
  contactId: z.string().min(1),
  kind: z.enum(INTERACTION_KINDS),
  date: day,
  note: z.string().max(NETWORK_LIMITS.interactionNote).optional(),
  addedAt: str,
  updatedAt: str,
  rev
})
/** An event or community (PRD v2.5 7.3). A link starts with https://; the last day is never before the first. */
export const NetworkEventSchema = z
  .object({
    id: str,
    name: z.string().min(1).max(NETWORK_LIMITS.eventName),
    kind: z.enum(EVENT_KINDS),
    link: z
      .string()
      .max(NETWORK_LIMITS.link)
      .regex(/^https:\/\/\S+$/)
      .optional(),
    date: day.optional(),
    until: day.optional(),
    time: time.optional(),
    host: z.string().max(NETWORK_LIMITS.eventHost).optional(),
    going: z.enum(EVENT_GOING).optional(),
    followUp: z.array(str).max(NETWORK_LIMITS.followUp),
    addedAt: str,
    updatedAt: str,
    rev
  })
  .refine((e) => !e.until || (!!e.date && e.until >= e.date), { message: 'an event ends on or after its first day' })

// Learning (PRD v2.5 8.1, 8.2).
const https = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^https:\/\/\S+$/)
/** Hours, in halves: more than none, at most `max`. */
const hours = (max: number) =>
  z
    .number()
    .positive()
    .max(max)
    .refine((h) => Number.isInteger(h * 2), { message: 'hours in halves' })
const unique = (xs: { id: string }[]) => new Set(xs.map((x) => x.id)).size === xs.length
/** A learning path (PRD v2.5 8.1): step and resource ids are unique within it. */
export const LearningPathSchema = z.object({
  id: str,
  goal: z.string().min(1).max(LEARN_LIMITS.goal),
  gap: z.string().min(1).max(LEARN_LIMITS.gap).optional(),
  targetIds: z.array(str).max(LEARN_LIMITS.linkedJobs),
  steps: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1).max(LEARN_LIMITS.step),
        hours: hours(LEARN_LIMITS.stepHours),
        week: z.number().int().min(1).max(LEARN_LIMITS.weeks),
        done: z.boolean()
      })
    )
    .max(LEARN_LIMITS.steps)
    .refine(unique, { message: 'step ids are unique' }),
  hoursPerWeek: z.number().int().min(1).max(LEARN_LIMITS.hoursPerWeek),
  start: day,
  resources: z
    .array(
      z.object({
        id: z.string().min(1),
        link: https(LEARN_LIMITS.link),
        title: z.string().min(1).max(LEARN_LIMITS.resourceTitle).optional(),
        says: z.string().min(1).max(LEARN_LIMITS.says).optional(),
        from: z.enum(RESOURCE_FROM),
        added: day
      })
    )
    .max(LEARN_LIMITS.resources)
    .refine(unique, { message: 'resource ids are unique' }),
  planId: str.optional(),
  addedAt: str,
  updatedAt: str,
  rev
})
/** A line of the learning log (PRD v2.5 8.2). */
export const LearnLogEntrySchema = z.object({
  id: str,
  date: day,
  hours: hours(LEARN_LIMITS.logHours),
  what: z.string().min(1).max(LEARN_LIMITS.what),
  link: https(LEARN_LIMITS.link).optional(),
  pathId: str.optional(),
  factId: str.optional(),
  addedAt: str,
  updatedAt: str,
  rev
})

// The inbox (PRD v2.5 5.3, 9.3). Claude writes it from outside the page, so every item is strict: an unknown field,
// a link that isn't a plain https:// address or a field over its most fails, and the item is left out.
const L = INBOX_LIMITS
const words = (max: number) => z.string().trim().min(1).max(max)
const inboxId = z.string().regex(new RegExp(`^[\\w-]{1,${L.id}}$`))
/** An https:// link to a host, with no user name or password in it. */
const inboxLink = https(L.link).refine((s) => {
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password
  } catch {
    return false
  }
})
const inboxBase = {
  id: inboxId,
  at: z.iso.datetime(),
  via: z.enum(INBOX_VIA),
  coach: inboxId.optional(),
  accepted: z.strictObject({ at: z.iso.datetime(), id: str.optional() }).optional(),
  rev
}
const why = words(L.why).optional()
export const InboxItemSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...inboxBase,
    kind: z.literal('job'),
    company: words(L.title),
    role: words(L.title),
    location: words(L.place).optional(),
    posted: day.optional(),
    link: inboxLink,
    says: words(L.says).optional(),
    why
  }),
  z.strictObject({
    ...inboxBase,
    kind: z.literal('contactStep'),
    contactId: inboxId,
    step: z.enum(CONTACT_STEPS),
    targetId: inboxId.optional(),
    why
  }),
  z.strictObject({
    ...inboxBase,
    kind: z.literal('resource'),
    title: words(L.title),
    link: inboxLink,
    says: words(L.says).optional(),
    pathId: inboxId.optional(),
    why
  }),
  z.strictObject({ ...inboxBase, kind: z.literal('note'), text: words(L.text) }),
  z.strictObject({
    ...inboxBase,
    kind: z.literal('event'),
    name: words(NETWORK_LIMITS.eventName),
    eventKind: z.enum(EVENT_KINDS),
    date: day.optional(),
    time: time.optional(),
    place: words(NETWORK_LIMITS.eventHost).optional(),
    link: inboxLink
  }),
  z.strictObject({
    ...inboxBase,
    kind: z.literal('briefing'),
    coach: inboxId,
    since: words(L.text).optional(),
    due: z
      .array(
        z.strictObject({
          kind: z.enum(DUE_KINDS),
          contactId: inboxId.optional(),
          targetId: inboxId.optional(),
          date: day,
          time: time.optional()
        })
      )
      .max(L.rows),
    next: z
      .array(
        z.strictObject({
          action: z.enum(NEXT_ACTION_NAMES).refine((a) => !CODE_STEPS.includes(a)),
          why: words(200),
          target: inboxId.optional(),
          prompt: words(MAX_PROMPT).optional()
        })
      )
      .max(MAX_NEXT_STEPS),
    found: z.array(inboxId).max(L.found)
  })
])

/** The mock interviewers 2.5 dropped with their personas (#507, PRD v2.5 Appendix A). */
const OLD_INTERVIEWERS = [
  'enterprise-director',
  'gcc-engineering-head',
  'nhs-ward-manager',
  'retail-regional-manager'
] as const
/** The countries other than the US that "Where are you searching?" offered before 2.5 (#505). */
const OLD_SEARCHING = ['uk', 'canada', 'india', 'australia', 'elsewhere'] as const
const PrefsSchema = z.object({
  showChecks: z.boolean(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
  // A file from before 2.5 may name another country: restored as it is, then the format 4 migration sets 'us' (#510).
  searching: z.enum(['us', ...OLD_SEARCHING]).optional(),
  usNote: z.boolean().optional(),
  notice: z.enum(['now', '2-weeks', '1-month', '2-months', '3-months-plus']).optional(),
  hideDone: z.boolean().optional(),
  runway: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  sendKey: z.enum(['enter', 'ctrl-enter']).optional(),
  hear: z.enum(['complete', 'as-it-arrives']).optional(),
  quiet: z.boolean().optional(),
  breakUntil: z.union([day, z.literal('open')]).optional(),
  backFrom: day.optional(),
  lastSeen: day.optional(),
  updateSeen: str.optional(),
  lastBackupAt: day.optional(),
  backupRemindFrom: day.optional(),
  missedSeen: str.optional(),
  inboxUsed: z.boolean().optional(),
  notify: z.boolean().optional(),
  notifySince: str.optional(),
  rev
})

/** A coach's id (PRD v2.5 6.4): a built-in one, or a person's own coach's. */
const coach = z.string().min(1).max(64)
/**
 * A coach (PRD v2.5 6.4). The built-in ids are reserved: a document under one is that coach, edited (`builtIn`), and a
 * person's own coach never takes one.
 */
export const CoachSchema = z
  .object({
    id: coach,
    builtIn: z.literal(true).optional(),
    name: z.string().min(2).max(COACH_LIMITS.name),
    purpose: z.string().min(1).max(COACH_LIMITS.purpose),
    voice: z.object({
      preset: z.enum(VOICE_PRESETS),
      words: z.string().max(COACH_LIMITS.voice).optional()
    }),
    charter: z.string().max(COACH_LIMITS.charter),
    toolGroups: z.array(z.enum(COACH_TOOL_GROUPS)).min(1).max(COACH_TOOL_GROUPS.length),
    reads: z.array(z.enum(COACH_READS)).max(COACH_READS.length),
    enabled: z.boolean(),
    schedule: z
      .discriminatedUnion('every', [
        z.object({ every: z.literal('daily'), time }),
        z.object({ every: z.literal('weekly'), day: z.number().int().min(0).max(6), time })
      ])
      .optional(),
    scheduledTaskId: z.string().min(1).max(200).optional(),
    hello: z.string().min(1).max(COACH_LIMITS.hello).optional(),
    starters: z.array(z.string().min(1).max(COACH_LIMITS.starter)).max(3).optional(),
    updatedAt: str,
    rev
  })
  .refine((c) => isBuiltInCoach(c.id) === (c.builtIn === true), { message: 'built-in coach ids are reserved' })
  .refine((c) => c.id !== 'career' || c.enabled, { message: 'the Career coach is always on' })
const REPLY_IDS = [
  'add-resume',
  'look-at-job',
  'what-can-you-do',
  'read-job',
  'read-page',
  'read-as-job',
  'add-to-profile',
  'just-talk',
  'open-profile',
  'open-jobs',
  'mood-laid-off',
  'mood-searching',
  'mood-changing',
  'mood-skip',
  'mood-working',
  'mood-returning',
  'mood-military',
  'mood-new',
  'mood-other',
  'mood-hard',
  // "Where are you searching?" from before 2.5 (#505): a file from before it may hold them, and the format 4 migration
  // takes them out of the conversation once it is restored (#510). Never offered.
  'where-us',
  'where-uk',
  'where-canada',
  'where-india',
  'where-australia',
  'where-elsewhere',
  'add-break',
  'show-lines',
  'see-sample',
  'just-ask',
  'read-jobs',
  'draft-note',
  'ask-skill-gap',
  'learn-first',
  'skill-map',
  'to-skill',
  'rethink-targets',
  'draft-referral',
  'got-a-name',
  'nobody-yet',
  'draft-informational',
  'draft-follow-up',
  'draft-school',
  'see-flags',
  'roles-fit',
  'shortlist',
  'try-again',
  'paste-instead',
  'add-credential',
  'add-clearance',
  'my-pitch',
  'screen-prep',
  'see-routes',
  'explain-break'
] as const
const reply = z.enum(REPLY_IDS)
const TopicSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('topic') }),
  z.object({ kind: z.literal('job'), targetId: str })
])
/** Claude's checked wording of First 90 days steps, by step id (#361). */
const ninetyWording = z.record(z.string().max(20), z.string().min(1).max(300))
const CardSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('source'), sourceId: str }),
  z.object({ type: z.literal('facts'), sourceId: str }),
  z.object({ type: z.literal('first-week'), planId: str }),
  z.object({ type: z.literal('direction') }),
  z.object({ type: z.literal('wellbeing'), dismissed: z.boolean().optional() }),
  z.object({ type: z.literal('job'), targetId: str }),
  z.object({
    type: z.literal('question'),
    targetId: str,
    check: z.enum(['work', 'place', 'years', 'pay', 'sponsor', 'must']),
    key: str
  }),
  z.object({
    type: z.literal('questions'),
    targetId: str,
    targetIds: z.array(str).min(1).optional(),
    items: z.array(z.object({ check: z.enum(['work', 'place', 'pay', 'sponsor', 'must']), key: str })).min(1)
  }),
  z.object({ type: z.literal('fit'), targetId: str }),
  z.object({
    type: z.literal('batch'),
    total: z.number().int().positive(),
    tried: z.number().int().nonnegative(),
    targetIds: z.array(str),
    stopped: z.boolean().optional()
  }),
  z.object({ type: z.literal('run'), runId: str }),
  z.object({ type: z.literal('handover'), to: coach, choice: z.enum(['switch', 'stay']).optional() }),
  z.object({ type: z.literal('gaps') }),
  z.object({ type: z.literal('skill-map') }),
  z.object({ type: z.literal('shortlist') }),
  z.object({
    type: z.literal('bridge'),
    recordId: str,
    gap: opt,
    savedId: opt,
    dismissed: z.boolean().optional(),
    suggested: z.array(z.string().min(1)).max(3).optional()
  }),
  z.object({ type: z.literal('bridge-offer'), sourceId: str, dismissed: z.boolean().optional() }),
  z.object({ type: z.literal('roles'), picked: opt, dismissed: z.boolean().optional() }),
  z.object({ type: z.literal('plan'), planId: str }),
  z.object({ type: z.literal('path'), pathId: str }),
  z.object({ type: z.literal('draft'), draftId: str }),
  z.object({ type: z.literal('pitch'), draftId: str }),
  z.object({ type: z.literal('routes') }),
  z.object({
    type: z.literal('story'),
    storyId: str.optional(),
    draft: StorySchema.omit({ id: true, createdAt: true, updatedAt: true, rev: true }).optional(),
    removed: z.literal(true).optional()
  }),
  z.object({
    type: z.literal('mock'),
    runId: str.optional(),
    targetId: str.optional(),
    // A mock from before 2.5 may name an interviewer that is gone (#507): a file from before it still loads, read as
    // the startup CTO, as the format 4 migration stores it (#510).
    interviewer: z
      .enum([...INTERVIEWERS, ...OLD_INTERVIEWERS])
      .transform((x): Interviewer => (INTERVIEWERS.find((i) => i === x) ? (x as Interviewer) : 'startup-cto')),
    turns: z
      .array(
        z.object({
          question: z.string().max(400),
          requirementId: str.optional(),
          recordId: str.optional(),
          answer: z.string().max(4000).optional(),
          feedback: z
            .array(z.object({ text: z.string().min(1), facts: z.array(str) }))
            .max(3)
            .optional(),
          fixed: z.literal(true).optional()
        })
      )
      .max(5),
    ended: z.enum(['done', 'stopped']).optional()
  }),
  z.object({ type: z.literal('interview-prep'), targetId: str }),
  z.object({
    type: z.literal('first-90'),
    targetId: str,
    planId: str.optional(),
    wording: ninetyWording.optional()
  }),
  z.object({ type: z.literal('offers') }),
  z.object({
    type: z.literal('offer-form'),
    offerId: str.optional(),
    saved: str.optional(),
    dismissed: z.literal(true).optional()
  }),
  z.object({ type: z.literal('outreach'), planId: str.optional(), targetIds: z.array(str).max(50) }),
  z.object({
    type: z.literal('screen-prep'),
    targetId: str,
    questions: z
      .array(
        z.object({
          question: z.string().min(1),
          outline: z.array(z.object({ text: z.string().min(1), facts: z.array(str) })).max(4)
        })
      )
      .max(8),
    by: z.literal('claude').optional()
  }),
  z.object({
    type: z.literal('contact'),
    quote: z.string().max(MAX_OWN_WORDS),
    ...contactFields,
    contactId: opt,
    dismissed: z.boolean().optional()
  }),
  z.object({
    type: z.literal('interaction'),
    contactId: str,
    kind: z.enum(INTERACTION_KINDS),
    date: day,
    lineId: opt,
    dismissed: z.boolean().optional()
  }),
  z.object({
    type: z.literal('flags'),
    notes: z.array(z.object({ key: str, text: z.string().max(CONTACT_LIMITS.note) }))
  }),
  z.object({
    type: z.literal('credential'),
    recordId: opt,
    dismissed: z.boolean().optional(),
    credType: z.enum(['licence', 'certification', 'clearance', 'recognition']).optional()
  }),
  z.object({ type: z.literal('aliases'), recordId: str }),
  z.object({ type: z.literal('work-questions') }),
  z.object({ type: z.literal('career-break'), breakId: opt, dismissed: z.boolean().optional() }),
  z.object({ type: z.literal('retry'), code: str, done: z.boolean().optional() }),
  z.object({ type: z.literal('claude-chat'), prompt: z.string().min(1).max(MAX_PROMPT) })
])
const doneSteps = z.array(z.number().int().nonnegative())
const draftFields = {
  kind: z.enum([
    'who',
    'referral',
    'informational',
    'follow-up',
    'school',
    'search',
    'pitch',
    'accept',
    'counter',
    'questions'
  ]),
  // Empty only for a pitch about no one job (#337), a note to a contact about the search (#475) and a reply to an offer
  // with no saved job (#360).
  targetId: z.string(),
  contactId: opt,
  offerId: opt,
  facts: z.array(str),
  leftOut: z.array(str),
  edited: z.string().max(CONTACT_LIMITS.edit).optional(),
  appliedOn: day.optional(),
  newThing: z.string().max(CONTACT_LIMITS.note).optional(),
  copiedOn: day.optional(),
  sentences: z
    .array(z.object({ text: z.string().min(1), facts: z.array(str) }))
    .max(20)
    .optional(),
  by: z.literal('claude').optional(),
  worded: z.record(z.string(), z.string().min(1).max(400)).optional()
}
/**
 * Plan and draft cards from before migration steps `2-plans` and `2-drafts`, which held the plan or draft itself. A
 * file or store from before them still has these; the steps turn each into a document and a card that points at it.
 */
const OldCardSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('first-week'), done: z.array(z.enum(FIRST_WEEK_ITEMS)) }),
  z.object({
    type: z.literal('plan'),
    gap: str,
    targetIds: z.array(str),
    done: doneSteps,
    removed: z.boolean().optional()
  }),
  z.object({ type: z.literal('draft'), ...draftFields })
])
const madeIn = z.object({ id: str, title: str }).optional()
const planBase = {
  id: str,
  targetIds: z.array(str),
  removed: z.boolean().optional(),
  madeIn,
  createdAt: str,
  updatedAt: str,
  rev
}
const PlanSchema = z.discriminatedUnion('kind', [
  z.object({ ...planBase, kind: z.literal('first-week'), done: z.array(z.enum(FIRST_WEEK_ITEMS)) }),
  z.object({
    ...planBase,
    kind: z.literal('learning'),
    gap: str,
    done: doneSteps,
    weeks: z.number().int().min(2).max(6).optional(),
    wording: z.array(z.string().min(1).max(300).nullable()).max(6).optional()
  }),
  z.object({ ...planBase, kind: z.literal('outreach'), done: z.array(str).max(100), passed: z.array(str).max(400) }),
  z.object({ ...planBase, kind: z.literal('first-90'), done: z.array(str).max(20), wording: ninetyWording.optional() })
])
const DraftSchema = z
  .object({ id: str, ...draftFields, madeIn, createdAt: str, updatedAt: str, rev })
  .refine((d) => d.kind === 'pitch' || d.kind === 'search' || d.targetId.length > 0, {
    message: 'a message draft needs its job'
  })
  .refine((d) => d.kind !== 'search' || !!d.contactId, { message: 'a note about the search needs its contact' })
const AliasSchema = z.object({
  id: str,
  name: z.string().min(1).max(200),
  other: z.array(z.string().min(1).max(200)).max(20),
  kind: z.enum(ALIAS_KINDS),
  addedAt: str,
  updatedAt: str,
  rev
})
const BlockSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('words'),
    text: z
      .string()
      .min(1)
      .max(MAX_OWN_WORDS - 1)
  }),
  z.object({ kind: z.literal('pasted'), as: z.enum(['link', 'text']), text: z.string().min(1) }),
  z.object({ kind: z.literal('file'), name: str, size: z.number().int().nonnegative() }),
  z.object({
    kind: z.literal('sentences'),
    items: z.array(z.object({ text: z.string().min(1), facts: z.array(str), posting: opt })),
    leftOut: z.array(z.object({ rule: str })),
    checkedAgainst: z.array(str),
    quiet: z.literal(true).optional(),
    by: z.literal('claude').optional()
  }),
  z.object({ kind: z.literal('card'), card: z.union([CardSchema, OldCardSchema]) }),
  z.object({
    kind: z.literal('divider'),
    coach,
    brief: z.object({ targetId: str.optional(), recordIds: z.array(str).max(30) }).optional()
  }),
  z.object({ kind: z.literal('note'), text: str }),
  z.object({ kind: z.literal('replies'), options: z.array(reply).min(1), picked: reply.optional(), about: opt }),
  z.object({
    kind: z.literal('next'),
    steps: z
      .array(
        z.object({
          action: z.enum(NEXT_ACTION_NAMES),
          target: opt,
          why: z.object({ text: z.string().min(1).max(300), facts: z.array(str) }).optional(),
          prompt: z.string().min(1).max(MAX_PROMPT).optional()
        })
      )
      .min(1)
      .max(MAX_NEXT_STEPS),
    picked: z
      .number()
      .int()
      .min(0)
      .max(MAX_NEXT_STEPS - 1)
      .optional()
  })
])
const MessageSchema = z.discriminatedUnion('from', [
  z.object({ id: str, at: str, from: z.literal('person'), blocks: z.array(BlockSchema).min(1) }),
  z.object({
    id: str,
    at: str,
    from: z.literal('coach'),
    coach,
    blocks: z.array(BlockSchema).min(1),
    hash: str.optional()
  })
])
const ConversationHeadSchema = z.object({
  id: str,
  title: z.string().min(1),
  titleBy: z.enum(['app', 'person']),
  topic: TopicSchema,
  coach,
  createdAt: str,
  updatedAt: str,
  rev
})
export const ConversationSchema = ConversationHeadSchema.extend({ messages: z.array(MessageSchema) })

/** A run (docs/specs/model.md, Runs): working state, so never in a backup. */
export const RunSchema = z.object({
  id: str,
  workflow: z.string().min(1).max(80),
  version: z.number().int().min(1),
  status: z.enum(RUN_STATUSES),
  steps: z.array(
    z.object({
      key: z.string().min(1).max(200),
      status: z.enum(STEP_STATUSES),
      input: z
        .union([
          z.object({ url: z.string().max(2000) }),
          z.object({ messageId: str, block: z.number().int().min(0) }),
          z.object({ messageId: str, turn: z.number().int().min(0).max(9) })
        ])
        .optional(),
      resultIds: z.array(str),
      // A code such as `rate-limited`, never words.
      error: z
        .string()
        .regex(/^[a-z0-9-]{1,40}$/)
        .optional()
    })
  ),
  done: z.number().int().min(0),
  total: z.number().int().min(0),
  conversationId: opt,
  lock: z.object({ tab: str, heartbeatAt: str }).optional(),
  createdAt: str,
  updatedAt: str,
  rev
})

/**
 * One entry of the activity log (docs/specs/model.md, Activity): ids and fixed values only, never words from the person
 * or from Claude. `part` is a plan step (a First-week item or a week's place); `from` and `to` are statuses or reviews.
 */
export const ActivitySchema = z.object({
  at: str,
  kind: z.enum(ACTIVITY_KINDS),
  ref: z.object({
    collection: z.enum(['records', 'targets', 'drafts', 'plans', 'learningPaths']),
    id: str,
    part: z
      .string()
      .regex(/^[a-z0-9-]{1,40}$/)
      .optional()
  }),
  from: z.union([status, review]).optional(),
  to: z.union([status, review]).optional(),
  seeded: z.literal(true).optional()
})
const ActivityDaySchema = z.object({ id: str, entries: z.array(ActivitySchema), rev })

/** A task's name as code gives it: a fixed name, never words from the person or from Claude. */
export const TASK_NAME = /^[A-Za-z0-9.-]{1,40}$/
const count = z.number().int().nonnegative()
/**
 * One entry of the diagnostics log (docs/specs/model.md, Diagnostics): numbers, fixed names and codes only. Strict, so
 * an entry with any other key is refused.
 */
export const DiagnosticSchema = z
  .object({
    at: z.iso.datetime(),
    task: z.string().regex(TASK_NAME),
    version: count.optional(),
    tier: z.enum(['quick', 'default', 'complex']),
    attempt: count,
    promptBytes: count,
    answerBytes: count,
    ms: count,
    code: z.enum(DIAGNOSTIC_CODES),
    reason: z.enum(AI_REASONS).optional(),
    turn: count.optional()
  })
  .strict()

export const BackupSchema = z.object({
  app: z.literal('careeros'),
  /** Any version up to this one; an older file is migrated in memory before it is restored. */
  schema: z.number().int().min(1).max(SCHEMA_VERSION),
  exportedAt: str,
  sources: z.array(SourceSchema),
  records: z.array(RecSchema),
  targets: z.array(TargetSchema),
  fitReads: z.array(FitReadSchema),
  resumes: z.array(ResumeDocSchema),
  direction: DirectionSchema.nullable(),
  linkedin: LinkedInSnapshotSchema.optional(),
  linkedinEdits: LinkedInEditsSchema.optional(),
  eligibility: EligibilitySchema.optional(),
  /** That first-run setup was skipped. */
  setup: z.object({ dismissed: z.boolean(), rev }).optional(),
  /** 2.0 conversations with their messages; a backup without them restores none. */
  conversations: z.array(ConversationSchema).optional(),
  prefs: PrefsSchema.optional(),
  /** Contacts the person added; a backup without them restores none. */
  contacts: z.array(ContactSchema).optional(),
  careerBreaks: z.array(CareerBreakSchema).optional(),
  /** The plans of conversations deleted before 2-plans (KeptPlans); a backup without them restores none. */
  keptPlans: z.array(ConversationSchema).optional(),
  plans: z.array(PlanSchema).optional(),
  drafts: z.array(DraftSchema).optional(),
  aliases: z.array(AliasSchema).optional(),
  /** The activity log's day documents (schema 2); a backup without them restores none. */
  activity: z.array(ActivityDaySchema).optional(),
  /** Interview stories and offers (schema 3); a backup without them restores none. */
  stories: z.array(StorySchema).optional(),
  offers: z.array(OfferSchema).optional(),
  /** Built-in coaches the person edited, and their own (format 4, PRD v2.5 6.4); a backup without them has none. */
  coaches: z.array(CoachSchema).optional(),
  /** The network log and events (format 4, PRD v2.5 7.2, 7.3); a backup without them has none. */
  interactions: z.array(InteractionSchema).max(MAX_INTERACTIONS).optional(),
  events: z.array(NetworkEventSchema).max(MAX_EVENTS).optional(),
  /** Learning paths and the learning log (format 4, PRD v2.5 8.1, 8.2); a backup without them has none. */
  learningPaths: z.array(LearningPathSchema).max(MAX_LEARNING_PATHS).optional(),
  learnLog: z.array(LearnLogEntrySchema).max(MAX_LEARN_LOG).optional(),
  /** The inbox (format 4, PRD v2.5 5.3, 10.4); only items that fit are exported, and the claim check runs on load. */
  inbox: z.array(InboxItemSchema).max(MAX_INBOX).optional()
})
