export type Id = string
export type Review = 'unreviewed' | 'confirmed' | 'rejected'
export interface Source {
  id: Id
  kind: 'resume' | 'linkedin' | 'link' | 'typed' | 'posting'
  name: string
  url?: string
  text: string
  addedAt: string
}
/** @internal test seam */
export interface Prov {
  sourceId: Id
  quote: string
  review: Review
  /** True when Claude's wording of the fact is not the quote word for word, so the person should compare them. */
  changed?: boolean
}
interface Base {
  id: Id
  prov: Prov
  updatedAt: string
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
} // dates 'YYYY' or 'YYYY-MM'; end 'present' allowed
/** @internal test seam */
export interface Education extends Base {
  kind: 'education'
  school: string
  degree?: string
  field?: string
  end?: string
}
interface Credential extends Base {
  kind: 'credential'
  name: string
  issuer?: string
  issued?: string
}
interface Skill extends Base {
  kind: 'skill'
  name: string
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
type Draft<R> = R extends Rec
  ? Omit<R, 'id' | 'updatedAt' | 'prov' | 'positionId' | 'bridgeOf' | 'plainTitle'> & {
      prov: { quote: string; changed?: boolean }
      positionRef?: number
    }
  : never
export type DraftRec = Draft<Rec>
export type ReqTier = 'gate' | 'core' | 'listed' | 'boilerplate'
export interface Requirement {
  id: Id
  text: string
  tier: ReqTier
  quote: string
}
export type Status =
  'To apply' | 'Applied' | 'Recruiter screen' | 'Interviewing' | 'Offer' | 'Rejected' | 'Withdrawn' | 'Skipped'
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
  status: Status
  contact?: string
  addedAt: string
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
  | 'other'
export type GateAnswer = 'yes' | 'no' | 'with-sponsorship'
/** What the person said about a kind of must-have. Kept on its own, never printed on a resume or in LinkedIn edits. */
export interface EligibilityAnswer {
  /** The kind of must-have for work authorization and relocation; for the rest, the kind and the requirement's words. */
  key: string
  kind: GateKind
  /** The requirement as the job put it when the person answered. */
  asked: string
  answer: GateAnswer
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
export interface ResumeDoc {
  id: Id
  targetId: Id
  lines: ResumeLine[]
  createdAt: string
}
export interface Direction {
  wants: string
  limits: string
  skipped: boolean
}
export const SCHEMA_VERSION = 1
