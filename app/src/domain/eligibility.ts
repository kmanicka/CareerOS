import type { EligibilityAnswer, FitRead, GateAnswer, GateKind, Id, Rec, Requirement, Verdict } from '../model/types'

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

// One answer covers every job for these kinds; for the rest the answer is about the requirement's own words.
const ONE_ANSWER = new Set<GateKind>(['work-authorization', 'relocation'])

const plainWords = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/** The key an answer about this requirement is kept under. */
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

const NO_SPONSOR =
  /without (?:visa )?sponsorship|no (?:visa )?sponsorship|(?:not|unable to) (?:able to )?sponsor|cannot sponsor/i

/** Whether "with sponsorship" is a fair answer: only for work authorization. */
export const offersSponsorship = (req: Pick<Requirement, 'text'>) => gateKind(req.text) === 'work-authorization'

/** True when the answer meets the must-have: yes, or with sponsorship where the job does not rule sponsorship out. */
export function meets(req: Pick<Requirement, 'text'>, answer: GateAnswer): boolean {
  return answer === 'yes' || (answer === 'with-sponsorship' && !NO_SPONSOR.test(req.text))
}

export function answerFor(req: Pick<Requirement, 'text'>, answers: EligibilityAnswer[]): EligibilityAnswer | undefined {
  const key = answerKey(req)
  return answers.find((a) => a.key === key)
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
 * in baseVerdict and baseReason, so an answer can be changed or removed later without asking Claude again.
 */
export function applyAnswers(
  fit: Pick<FitRead, 'items' | 'verdict' | 'reason' | 'baseVerdict' | 'baseReason'>,
  requirements: Requirement[],
  answers: EligibilityAnswer[]
): Applied {
  const baseVerdict: Verdict = fit.baseVerdict ?? fit.verdict
  const baseReason = fit.baseReason ?? fit.reason
  const asks: Id[] = []
  const failed: Requirement[] = []
  const items = fit.items.map((it) => {
    const req = requirements.find((r) => r.id === it.requirementId)
    if (!req || req.tier !== 'gate' || it.recordIds.length > 0) return it
    const a = answerFor(req, answers)
    if (!a) {
      asks.push(req.id)
      return { ...it, result: 'new' as const, note: ASK_NOTE }
    }
    if (meets(req, a.answer)) return { ...it, result: 'met' as const, note: SAID_YES }
    failed.push(req)
    return { ...it, result: 'new' as const, note: SAID_NO }
  })
  const verdict: Verdict = failed.length > 0 ? 'skip' : baseVerdict
  const reason = failed.length > 0 ? saidNoReason(failed[0].text) : baseReason
  return { items, verdict, reason, asks, baseVerdict, baseReason }
}
