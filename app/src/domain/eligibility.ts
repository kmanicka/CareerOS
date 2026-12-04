import type {
  CredentialStatus,
  EligibilityAnswer,
  FitRead,
  GateAnswer,
  GateKind,
  Id,
  Rec,
  Requirement,
  Target,
  Verdict
} from '../model/types'

// Must-haves the profile cannot show, and what the person says about them. None of this calls Claude.

// The order matters: the first kind whose words match wins.
const KINDS: [GateKind, RegExp][] = [
  [
    'work-authorization',
    /authori[sz]|sponsor|visa\b|citizen|right to work|work permit|green card|eligib\w* to work|legally (?:able|allowed|entitled) to work/i
  ],
  ['relocation', /relocat|willing to move/i],
  ['notice', /notice period|available to start|start (?:date|within|immediately)|join within/i],
  ['travel', /\btravel/i],
  ['onsite', /on-?site|in[- ]office|in the office|\bhybrid\b|in person|days? (?:a|per) week/i],
  ['clearance', /clearance|\bsecret\b|ts\/sci|polygraph|security vetting/i],
  ['licence', /licen[cs]|certif|\bregistered\b|registration|board[- ]certified/i],
  ['language', /fluen|bilingual|languages?\b|\bspeak|proficien\w* in [A-Z]/i],
  ['location', /based in|located in|\breside|\blive in|within \d+ (?:miles|km)|commut|local to/i]
]

/** The kind of a must-have, from its words. */
export function gateKind(text: string): GateKind {
  return KINDS.find(([, re]) => re.test(text))?.[0] ?? 'other'
}

// "Yes, with adjustments" means something only for place, office days, travel and other must-haves (#430).
const ADJUSTABLE = new Set<GateKind>(['relocation', 'onsite', 'location', 'travel', 'other'])
/** True when a must-have with these words may be answered "Yes, with adjustments". */
export const takesAdjustments = (text: string): boolean => ADJUSTABLE.has(gateKind(text))

// One answer covers every job for these kinds; for the rest the answer is about the requirement's own words.
const ONE_ANSWER = new Set<GateKind>(['work-authorization', 'relocation'])

const plainWords = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * The key an answer about this requirement is kept under. Work authorization is about the US (PRD v2.5 D2), so one
 * answer covers every job that asks it, as relocation does.
 */
export function answerKey(req: Pick<Requirement, 'text'>): string {
  const kind = gateKind(req.text)
  return ONE_ANSWER.has(kind) ? kind : `${kind}:${plainWords(req.text)}`
}

/**
 * Whether a record can show a must-have of this kind. Work authorization, relocation, on-site days, travel and notice
 * period are things only the person can say, so no record shows them (a skill does not show a visa).
 */
export function canShow(kind: GateKind, rec: Rec): boolean {
  switch (kind) {
    case 'work-authorization':
    case 'relocation':
    case 'onsite':
    case 'travel':
    case 'notice':
      return false
    case 'location':
      return rec.kind === 'person' || rec.kind === 'position'
    case 'clearance':
    case 'licence':
      return rec.kind === 'credential'
    case 'language':
      return rec.kind === 'skill' || rec.kind === 'education' || rec.kind === 'credential'
    default:
      return true
  }
}

/** True for a must-have only a credential can show, whose status code reads (PRD 6.5, 9.9): a licence or a clearance. */
export const isCredentialAsk = (req: Pick<Requirement, 'text' | 'tier'>): boolean =>
  req.tier === 'gate' && (gateKind(req.text) === 'licence' || gateKind(req.text) === 'clearance')

type Cred = Extract<Rec, { kind: 'credential' }>
/**
 * How the credentials an item rests on stand, by the status only the person sets: held when one is active; unset when
 * none is active and one has no status; otherwise not held, with the first one's status. Undefined when no credential
 * that is not rejected is behind it. "In progress" is never held.
 */
export type Standing =
  | { state: 'held'; id: Id }
  | { state: 'unset'; id: Id }
  | { state: 'not-held'; id: Id; name: string; status: Exclude<CredentialStatus, 'active'> }
export function standingOf(recordIds: Id[], records: Rec[]): Standing | undefined {
  const creds = recordIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is Cred => r?.kind === 'credential' && r.prov.review !== 'rejected')
  if (creds.length === 0) return undefined
  const active = creds.find((c) => c.status === 'active')
  if (active) return { state: 'held', id: active.id }
  const unset = creds.find((c) => !c.status)
  if (unset) return { state: 'unset', id: unset.id }
  const c = creds[0]
  return { state: 'not-held', id: c.id, name: c.name, status: c.status as Exclude<CredentialStatus, 'active'> }
}

const STATUS_PHRASE: Record<Exclude<CredentialStatus, 'active'>, string> = {
  'in-progress': 'in progress',
  lapsed: 'lapsed',
  expired: 'expired',
  eligible: 'eligible, but you are not read in',
  applied: 'applied for, not yet recognised',
  assessed: 'assessed as equivalent, not yet recognised'
}
/** The note on a licence or clearance must-have met only by credentials that are not active. */
const notHeldNote = (name: string, status: Exclude<CredentialStatus, 'active'>) =>
  `Your ${name} is ${STATUS_PHRASE[status]}.`

/**
 * Reads the status of the credentials behind each licence or clearance must-have, after the fit read's own check: one
 * met only by credentials that are not active becomes "new" (Not met), with "Your <name> is <status>." as its note. Its
 * records stay, so the card can show the credential. A credential with no status set leaves the item as it was; the
 * screens say "Status not set" beside it. Returns the items and the requirements it lowered.
 */
export function applyCredentialStatus<
  I extends Pick<FitRead['items'][number], 'requirementId' | 'result' | 'recordIds' | 'note'>
>(items: I[], requirements: Requirement[], records: Rec[]): { items: I[]; lowered: Requirement[] } {
  const lowered: Requirement[] = []
  const out = items.map((it) => {
    const req = requirements.find((r) => r.id === it.requirementId)
    if (!req || !isCredentialAsk(req) || it.result === 'new') return it
    const s = standingOf(it.recordIds, records)
    if (s?.state !== 'not-held') return it
    lowered.push(req)
    return { ...it, result: 'new' as const, note: notHeldNote(s.name, s.status) }
  })
  return { items: out, lowered }
}

const NO_SPONSOR =
  /without (?:visa )?sponsorship|no (?:visa )?sponsorship|(?:not|unable to) (?:able to )?sponsor|cannot sponsor/i

/** True when the answer meets the must-have: yes, or with sponsorship where the job does not rule sponsorship out. */
export function meets(req: Pick<Requirement, 'text'>, answer: GateAnswer): boolean {
  return (
    answer === 'yes' || answer === 'with-adjustments' || (answer === 'with-sponsorship' && !NO_SPONSOR.test(req.text))
  )
}

/**
 * The key a "Yes, with adjustments" answer is kept under: the question's key and the job, so it never carries over to
 * another job (PRD 9.7). Every other answer is kept under the question's own key and is used for every job.
 */
export const jobKey = (key: string, targetId: Id) => `${key}@${targetId}`

/** The person's answer to a question for this job: the one for this job alone first, then the one for every job. */
export function answerIn(answers: EligibilityAnswer[], key: string, targetId?: Id): EligibilityAnswer | undefined {
  return (
    (targetId ? answers.find((a) => a.key === jobKey(key, targetId)) : undefined) ?? answers.find((a) => a.key === key)
  )
}

export function answerFor(
  req: Pick<Requirement, 'text'>,
  answers: EligibilityAnswer[],
  targetId?: Id
): EligibilityAnswer | undefined {
  return answerIn(answers, answerKey(req), targetId)
}

// Years of experience and degrees are gaps, never deal-breakers or must-haves to say No to (PRD 9.7, 9.9).
const YEARS_ASK = /\b\d{1,2}\s*(?:\+|plus|or more|(?:-|–|to)\s*\d{1,2})?\s*years?\b/i
const DEGREE_ASK =
  /\b(?:bachelor'?s?|master'?s?|degree|b\.?sc?\b|b\.?a\.?\b|b\.?tech|m\.?sc?\b|mba|ph\.?d|doctorate|diploma|graduate of)\b/i
/** True when a requirement asks for years of experience or a degree: read as a gap, never as a Skip. */
export const isSoftAsk = (req: Pick<Requirement, 'text'>) => YEARS_ASK.test(req.text) || DEGREE_ASK.test(req.text)
/** True when a requirement asks for a degree. */
export const isDegreeAsk = (req: Pick<Requirement, 'text'>) => DEGREE_ASK.test(req.text)

// "5+ years in instructional design", "3 years of experience with Python", "8 years of product management". Plain
// "5+ years of experience" names no field.
const QUALIFIERS = '(?:(?:relevant|professional|industry|hands-on|practical|related|direct|progressive|work)\\s+)*'
const YEARS_IN = new RegExp(
  `\\byears?\\s+(?:of\\s+)?${QUALIFIERS}(?:experience\\s+)?(?:in|with|as|doing|leading|managing|building|running)\\s+(\\S.*)$`,
  'i'
)
const YEARS_OF = new RegExp(`\\byears?\\s+of\\s+(?!${QUALIFIERS}experience\\b)(\\S.*)$`, 'i')
/** The field a years requirement names ("instructional design"), or undefined when it names none or asks no years. */
export function yearsField(req: Pick<Requirement, 'text'>): string | undefined {
  if (!YEARS_ASK.test(req.text)) return undefined
  const m = YEARS_IN.exec(req.text) ?? YEARS_OF.exec(req.text)
  const field = m?.[1].replace(/[.;,:!]+$/, '').trim()
  return field || undefined
}

/**
 * The key a degree or years answer is kept under: its kind, the requirement's words and the job, so it is for that job
 * only. These answers are the person's: never sent to Claude, never printed, and they never change a verdict.
 */
export const softKey = (kind: 'degree' | 'years', req: Pick<Requirement, 'text'>, targetId: Id) =>
  jobKey(`${kind}:${plainWords(req.text)}`, targetId)

/** The person's answer about a degree requirement of this job: is their experience usually accepted in its place? */
export const degreeAnswer = (req: Pick<Requirement, 'text'>, answers: EligibilityAnswer[], targetId: Id) =>
  isDegreeAsk(req) ? answers.find((a) => a.key === softKey('degree', req, targetId)) : undefined

/** True when the person said their experience is accepted in place of this degree: no longer a top gap. */
export const acceptedInstead = (req: Pick<Requirement, 'text'>, answers: EligibilityAnswer[], targetId: Id) =>
  degreeAnswer(req, answers, targetId)?.answer === 'yes'

/** The roles the person picked as counting toward a years requirement in a field, for this job; undefined before. */
export const rolesPicked = (
  req: Pick<Requirement, 'text'>,
  answers: EligibilityAnswer[],
  targetId: Id
): Id[] | undefined =>
  yearsField(req) && !isDegreeAsk(req)
    ? answers.find((a) => a.key === softKey('years', req, targetId))?.roles
    : undefined

/**
 * Posting phrases that may not be needed for the job (PRD 9.7): shown as such on the fit read, never as the person's
 * gaps. Fixed list, reviewed like copy.
 */
const MAY_NOT_NEED = [
  /\bnative (?:english )?speaker\b/i,
  /\bnative[- ]level english\b/i,
  /\bdigital native\b/i,
  /\brecent (?:college |university )?grad(?:uate)?s?\b/i,
  /\b(?:must|able to|ability to) lift \d+\s*(?:lb|lbs|pounds|kg|kilos?)\b/i,
  /\byoung(?: and)? (?:dynamic|energetic)\b/i
]
export const mayNotBeNeeded = (req: Pick<Requirement, 'text'>) => MAY_NOT_NEED.some((re) => re.test(req.text))

export type SponsorshipSays = 'sponsors' | 'no-sponsor' | 'unknown'
const SPONSORS =
  /\b(?:will|can|do|does|able to|happy to) (?:provide |offer )?(?:visa )?sponsor|sponsorship (?:is |will be )?(?:available|provided|offered)|(?:we|company) sponsors?\b|visa sponsorship (?:available|provided)/i
/**
 * What the posting says about sponsorship (PRD 9.9), with its own words: "Sponsors", "Doesn't sponsor", or "The posting
 * doesn't say". Read from the posting's words the requirements keep, never from Claude's summary of them.
 */
export function sponsorshipOf(t: Pick<Target, 'requirements' | 'knockouts'>): {
  says: SponsorshipSays
  quote?: string
} {
  const lines = [...t.requirements.flatMap((r) => [r.quote, r.text]), ...t.knockouts].filter(Boolean)
  const no = lines.find((l) => NO_SPONSOR.test(l))
  if (no) return { says: 'no-sponsor', quote: no }
  const yes = lines.find((l) => SPONSORS.test(l))
  if (yes) return { says: 'sponsors', quote: yes }
  return { says: 'unknown' }
}

// What a must-have's note says, once the person has answered or still needs to.
export const SAID_YES = 'You said you can meet this.'
const SAID_NO = "You said you can't meet this."
export const ASK_NOTE = 'Not shown in your profile. Say below whether you can meet it.'
export const saidNoReason = (req: string) => `You said you can't meet this must-have: ${req}`
type Applied = Pick<FitRead, 'items' | 'verdict' | 'reason' | 'asks' | 'baseVerdict' | 'baseReason'>

/**
 * Applies the person's answers to the must-haves a read could not show (a gate with no record behind it): "yes" meets
 * it, "no" forces "skip", and no answer leaves it to ask about. The verdict and reason otherwise are the read's own, kept
 * in baseVerdict and baseReason, so an answer can be changed or removed later without asking Claude again. A notice
 * must-have is asked Yes or No, as is usual in the US.
 */
export function applyAnswers(
  fit: Pick<FitRead, 'items' | 'verdict' | 'reason' | 'baseVerdict' | 'baseReason'> & { targetId?: Id },
  requirements: Requirement[],
  answers: EligibilityAnswer[]
): Applied {
  const baseVerdict: Verdict = fit.baseVerdict ?? fit.verdict
  const baseReason = fit.baseReason ?? fit.reason
  const asks: Id[] = []
  const failed: string[] = []
  const items = fit.items.map((it) => {
    const req = requirements.find((r) => r.id === it.requirementId)
    // Years and degrees stay gaps (PRD 9.7); a posting phrase that may not be needed is never asked about.
    if (!req || req.tier !== 'gate' || it.recordIds.length > 0 || isSoftAsk(req) || mayNotBeNeeded(req)) return it
    const a = answerFor(req, answers, fit.targetId)
    if (!a) {
      asks.push(req.id)
      return { ...it, result: 'new' as const, note: ASK_NOTE }
    }
    if (meets(req, a.answer)) return { ...it, result: 'met' as const, note: SAID_YES }
    failed.push(saidNoReason(req.text))
    return { ...it, result: 'new' as const, note: SAID_NO }
  })
  const verdict: Verdict = failed.length > 0 ? 'skip' : baseVerdict
  const reason = failed.length > 0 ? failed[0] : baseReason
  return { items, verdict, reason, asks, baseVerdict, baseReason }
}
