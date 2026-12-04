import type { Rec } from '../model/types'
import { says } from './draftRules'
import type { LineProblem } from './rules'
import { plain } from './text'

// The job a draft is for is never evidence about the person (PRD 9.2 item 4, #222). A draft names the target job's
// title and company because the person is applying for it; a sentence that gives the person that title at that
// company claims a job they don't have. None of this calls Claude.

/** The job a draft is written for: its title and company, as the person saved them on Jobs. */
export interface TargetJob {
  role: string
  company: string
}

/** Why the person's edit of a draft fails: a line rule, or a sentence that claims the target job. */
export type EditProblem = LineProblem | 'claims-target-job'

const SUFFIX = /[\s,]+(?:inc|llc|ltd|limited|corp|corporation|co|plc|gmbh|company)\.?$/i
/** The company without a legal suffix or end punctuation: "Acme, Inc." is "Acme". */
const coreCompany = (s: string) =>
  plain(s)
    .trim()
    .replace(SUFFIX, '')
    .replace(/[.,\s]+$/, '')
/** The title without what follows a comma, a bracket or a dash: "Senior Product Manager, Payments" is "Senior Product Manager". */
const coreTitle = (s: string) =>
  plain(s)
    .split(/\s*(?:[,(]|\s[-–—|·]\s)/)[0]
    .trim()
const fold = (s: string) => plain(s).toLowerCase().replace(/\s+/g, ' ').trim()
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Words that say the person holds or held a job: "I was", "I've been", "my role", "currently".
const HOLDS =
  /\b(?:i was|i've been|i have been|i served|i worked|i work|i held|i hold|i led|i lead|i ran|i run|my (?:current |last |previous |old )?(?:role|title|job|position)|currently|formerly|previously)\b/i
// Words that say the person wants the job: applying, interested, a role or an opening.
const WANTS =
  /\b(?:apply|applying|applied|application|interested|join|joining|opening|openings|posting|advert|advertised|vacancy|opportunity|interview|consider|considered|considering|refer|referral|hiring|candidate|looking at|looking for|keen|role|roles|position|job)\b/i

/**
 * True when `sentence` says the person holds or held a role ("I was", "my role", "I'm a …"). In such a sentence the
 * target job's words are not evidence for the role it names (#425).
 */
export function holdsARole(sentence: string): boolean {
  const t = plain(sentence).replace(/[’‘]/g, "'")
  return HOLDS.test(t) || /\bi(?:'m| am)\s+(?:a|an|the|now|currently)\b/i.test(t)
}

/**
 * True when `sentence` gives the person the target job's title at the target company: it names both, and either says
 * the person holds or held it ("I was", "I'm a", "my role") or says nothing about wanting it ("Jordan Rivera, Senior
 * Product Manager at Acme"). It is false when the person's confirmed facts hold a role with that title at that company,
 * or when the sentence is about applying ("I'm applying for the Senior Product Manager role at Acme").
 */
export function claimsTargetJob(sentence: string, target: TargetJob, records: Rec[]): boolean {
  const title = coreTitle(target.role)
  const company = coreCompany(target.company)
  if (!title || !company || !says(sentence, title) || !says(sentence, company)) return false
  const theirs = records.some(
    (r) =>
      r.kind === 'position' &&
      r.prov.review === 'confirmed' &&
      fold(coreCompany(r.organization)) === fold(company) &&
      says(r.title, title)
  )
  if (theirs) return false
  const t = plain(sentence).replace(/[’‘]/g, "'")
  const isTitle = new RegExp(
    `\\bi(?:'m| am)\\s+(?:(?:a|an|the|now|currently)\\s+)?${esc(title).replace(/\s+/g, '\\s+')}`,
    'i'
  )
  return HOLDS.test(t) || isTitle.test(t) || !WANTS.test(t)
}

// A saved job's company named as the person's employer (#541): "You already worked at Acme", "You built the payments
// API at Stripe". The company may be named as the job's ("the role at Acme", "Acme needs this"), never as where the
// person did or held something, unless a fact the sentence cites is a position there.

// The person did or held something: a past deed, or their time and experience there.
const DID =
  /\b(?:\w{3,}ed|built|ran|led|wrote|made|grew|held|spent|cut|drove|won|taught|been|was|were|work|works|working|experience|years?|tenure|time|stint|role there)\b/i
// Words that end in "ed" but are no deed.
const NOT_DID = /\b(?:need|needed|feed|seed|speed|indeed|proceed|succeed|exceed|embed|based|interested|advertised)\b/gi
// The company is the job's: applying, its roles, what it asks, or what the person would do there.
const JOB_SIDE =
  /\b(?:apply|applying|applied|application|roles?|positions?|jobs?|openings?|postings?|interview\w*|hiring|hires?|would|could|will|might|['’]d|['’]ll|fit|fits|match\w*|needs?|asks?|wants?|looking|join|joining|team needs|offer\w*)\b/i

/**
 * True when a sentence about the person places them at one of `companies` (the saved jobs' employers): at, for, with,
 * from, inside or joined the company in a clause that says they did or held something there, and nothing about the job.
 * False when `positions` (the positions the sentence cites, or every live one when it cites none) hold that company.
 */
export function claimsEmployer(sentence: string, companies: readonly string[], positions: readonly Rec[]): boolean {
  const clauses = plain(sentence)
    .replace(/[’‘]/g, "'")
    .split(/[,;:–—]|\b(?:but|and|so|while|whereas|because|which|where)\b/i)
  for (const raw of new Set(companies)) {
    const company = coreCompany(raw)
    if (!company) continue
    if (positions.some((p) => p.kind === 'position' && fold(coreCompany(p.organization)) === fold(company))) continue
    const at = new RegExp(
      `\\b(?:at|for|with|from|inside|within|joined|join)\\s+(?:the\\s+)?${esc(company).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`,
      'iu'
    )
    if (clauses.some((c) => at.test(c) && DID.test(c.replace(NOT_DID, ' ')) && !JOB_SIDE.test(c))) return true
  }
  return false
}
