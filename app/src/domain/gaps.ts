import { acceptedInstead, answerFor, gateKind, meets } from './eligibility'
import { relatedFact } from './related'
import type { Direction, EligibilityAnswer, FitRead, GateKind, Id, Rec, Target } from '../model/types'

// Gaps across jobs (docs/specs/skills.md): the requirements no fact meets across every saved job's latest fit read,
// what kind each gap is, and when to rethink the targets. Code over the saved jobs, their reads and the records; none
// of it asks Claude. It returns data (keys, ids, counts, kinds); the words are the caller's.

/** What kind of gap it is, where code can tell; "unknown" when it can't, rather than a guess. */
export type GapKind = 'related' | 'learnable' | 'role' | 'unknown'

export interface Gap {
  /** The requirement's words, ignoring case, punctuation and spacing: the same ask in two jobs is one gap. */
  key: string
  /** The words of the first job that asked for it. */
  text: string
  /** How many jobs ask for it as a must-have (a must-have or core requirement), and as a nice-to-have. */
  must: number
  nice: number
  /** The jobs that ask for it, in the order they were saved. */
  targetIds: Id[]
  kind: GapKind
  /** For related work: the fact to describe in the new field's words. */
  relatedId?: Id
}

export interface GapsView {
  gaps: Gap[]
  /** Saved jobs, and how many of them have a fit read (only those are counted). */
  jobs: number
  read: number
}

/**
 * How to read a requirement's words: its words, and its proper terms (a tool, a method, an acronym). The honesty layer
 * owns both and sits above domain/, so the caller hands them in (`wordsOf` and `properTerms` from honesty/checks.ts).
 */
export interface WordReader {
  wordsOf(text: string): string[]
  properTerms(text: string): string[]
}

/** A requirement's words as a gap's key: lower case, punctuation and spacing folded. */
export const gapKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()

/** The words of a text for whole-word comparison: lower case, "+" and "#" kept (C++, C#), dots kept inside (Node.js). */
export const wordsIn = (text: string): string[] =>
  (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu) ?? []).map((w) => w.replace(/\.+$/, ''))

// Must-haves only the person can say (deal-breakers and the like): never a gap to learn.
const PERSON_ONLY = new Set<GateKind>(['work-authorization', 'relocation', 'onsite', 'location', 'travel', 'notice'])

// Asks that come with time in a role: years, a track record, leading people, seniority, a clearance.
const NEEDS_ROLE =
  /\b\d+\s*\+?\s*(?:(?:-|–|to)\s*\d+\s*)?years?\b|\byears of\b|\btrack record\b|\bproven\b|\bpeople manag|\bmanag(?:e|ed|ing) (?:a |people|teams?|engineers|staff|direct)|\bmanagement experience\b|\b(?:lead|led|leading) (?:a |cross-functional |engineering )?teams?\b|\bdirect reports\b|\bclearance\b|\bexperience (?:as|leading|managing|owning|running)\b|\bseniority\b|\bexecutive\b|\bP&L\b/i
/** True when a requirement asks for time in a role (years, a track record, leading people): no plan can give it. */
export const needsRole = (text: string) => NEEDS_ROLE.test(text)
// Asks for familiarity with something, which weeks of practice can give.
const LEARNABLE_LEAD = /^(?:familiarity|knowledge|working knowledge|understanding|exposure|awareness|comfort|basic)\b/i

/**
 * The kind of a gap, from its words and the person's records, in this order: related work when a fit read found it
 * partly or in another setting and named a fact for it; needs a role to get when it asks for time in a role; learnable
 * in weeks when it asks for familiarity, or names a tool or method in six words or fewer; otherwise not known.
 */
export function gapKind(text: string, relatedId: Id | undefined, read: WordReader): GapKind {
  if (relatedId) return 'related'
  if (NEEDS_ROLE.test(text)) return 'role'
  if (LEARNABLE_LEAD.test(text) || (read.wordsOf(text).length <= 6 && read.properTerms(text).length > 0))
    return 'learnable'
  return 'unknown'
}

// Words too common to say a job's role is the one the person wants.
const FILLER = new Set(['and', 'the', 'for', 'with', 'from', 'into', 'role', 'roles', 'job', 'jobs'])
/** The words of the role the person wants that can tie a job's role to it. */
const wantWords = (direction?: Direction | null) =>
  new Set(wordsIn(direction?.wants ?? '').filter((w) => w.length >= 3 && !FILLER.has(w)))

export interface GapsInput {
  targets: Target[]
  fits: Map<Id, FitRead>
  records: Rec[]
  answers: EligibilityAnswer[]
  /** The person's direction: among equal counts, gaps from jobs whose role shares a word with what they want lead. */
  direction?: Direction | null
  read: WordReader
}

/**
 * The requirements no fact meets, across every saved job's latest fit read: an item the read found "new" or "partly".
 * Standard wording, must-haves only the person can say (or has said yes to), and a degree the person said their
 * experience is accepted in place of for that job are left out. Must-haves first, then most jobs, then gaps from jobs
 * whose role fits the person's direction (PRD 10), then by words.
 */
export function gapsAcross({ targets, fits, records, answers, direction, read: reader }: GapsInput): GapsView {
  const found = new Map<string, { text: string; must: Set<Id>; nice: Set<Id>; ids: Id[] }>()
  const related = new Map<string, Id>()
  let read = 0
  const jobs = [...targets].sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  for (const t of jobs) {
    const fit = fits.get(t.id)
    if (!fit) continue
    read++
    const reqs = new Map(t.requirements.map((r) => [r.id, r]))
    for (const item of fit.items) {
      const req = reqs.get(item.requirementId)
      if (!req || req.tier === 'boilerplate') continue
      // A degree the person said their experience is usually accepted in place of, for this job (PRD 9.7).
      if (acceptedInstead(req, answers, t.id)) continue
      if (req.tier === 'gate') {
        if (PERSON_ONLY.has(gateKind(req.text))) continue
        const said = answerFor(req, answers)
        if (said && meets(req, said.answer)) continue
      }
      const key = gapKey(req.text)
      if (!key) continue
      if ((item.result === 'partly' || item.result === 'transferable') && !related.has(key)) {
        const fact = relatedFact(item.recordIds, records)
        if (fact) related.set(key, fact.id)
      }
      if (item.result !== 'new' && item.result !== 'partly') continue
      const g = found.get(key) ?? { text: req.text, must: new Set<Id>(), nice: new Set<Id>(), ids: [] }
      ;(req.tier === 'listed' ? g.nice : g.must).add(t.id)
      if (!g.ids.includes(t.id)) g.ids.push(t.id)
      found.set(key, g)
    }
  }
  const wants = wantWords(direction)
  const byId = new Map(targets.map((t) => [t.id, t]))
  const fitsWants = (g: Gap) =>
    wants.size > 0 && g.targetIds.some((id) => wordsIn(byId.get(id)?.role ?? '').some((w) => wants.has(w))) ? 1 : 0
  const gaps = [...found.entries()].map(([key, g]): Gap => {
    // A job that asks for it as a must-have counts there, not again as a nice-to-have.
    const nice = [...g.nice].filter((id) => !g.must.has(id)).length
    const relatedId = related.get(key)
    return {
      key,
      text: g.text,
      must: g.must.size,
      nice,
      targetIds: g.ids,
      kind: gapKind(g.text, relatedId, reader),
      ...(relatedId ? { relatedId } : {})
    }
  })
  gaps.sort((a, b) => b.must - a.must || b.nice - a.nice || fitsWants(b) - fitsWants(a) || a.text.localeCompare(b.text))
  return { gaps, jobs: targets.length, read }
}

/** True when a must-have that needs a role to get is asked for by most of the jobs read: time to rethink the targets. */
export const rethinkTargets = (g: Gap, read: number) => g.kind === 'role' && g.must * 2 > read
