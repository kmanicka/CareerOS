import type { Id, Rec, Section } from '../model/types'
import { checkLine, type LineContext, type LineProblem } from './checks'

// What a resume line must rest on, beyond the figure check. None of this calls Claude.

export type ResumeProblem = LineProblem | 'wrong-basis'
export type LineShape = { section: Section; positionId?: Id; text: string; restsOn: Id[] }
export type Inspected = { ok: true; needsConfirm: boolean } | { ok: false; problem: ResumeProblem; term?: string }

/** What a line may name beyond the records it rests on: the person's skills and name, and any extra records (its position). */
export function lineContext(byId: Map<Id, Rec>, extraIds: Id[] = []): LineContext {
  const records = [...byId.values()].filter((r) => r.prov.review !== 'rejected')
  return {
    skills: records.flatMap((r) => (r.kind === 'skill' ? [r.name] : [])),
    personName: records.find((r) => r.kind === 'person')?.name,
    extraIds
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The honesty line check plus the shape of each section:
 * an experience line names a position that is not rejected, rests only on that position or its achievements, and on at least one achievement;
 * a skills line is the name of a skill record it rests on; education and credentials lines rest only on their own kind.
 */
export function inspectLine(line: LineShape, byId: Map<Id, Rec>): Inspected {
  const base = checkLine(line, byId, lineContext(byId, line.positionId ? [line.positionId] : []))
  if (!base.ok) return base
  const recs = line.restsOn.map((id) => byId.get(id) as Rec)
  const wrong: Inspected = { ok: false, problem: 'wrong-basis' }
  switch (line.section) {
    case 'experience': {
      if (!line.positionId) return wrong
      const pos = byId.get(line.positionId)
      if (!pos) return { ok: false, problem: 'unknown-record' }
      if (pos.kind !== 'position') return wrong
      if (pos.prov.review === 'rejected') return { ok: false, problem: 'rejected-record' }
      const mine = recs.every((r) => r.id === pos.id || (r.kind === 'achievement' && r.positionId === pos.id))
      if (!mine) return wrong
      // It must rest on something the person did there, not on the position alone.
      return recs.some((r) => r.kind === 'achievement') ? base : { ok: false, problem: 'no-basis' }
    }
    case 'skills':
      return recs.some((r) => r.kind === 'skill' && same(r.name, line.text)) ? base : wrong
    case 'education':
      return recs.every((r) => r.kind === 'education') ? base : wrong
    case 'credentials':
      return recs.every((r) => r.kind === 'credential') ? base : wrong
    default:
      return base
  }
}

const BANNED = [
  'results-driven',
  'passionate',
  'synergy',
  'seasoned',
  'visionary',
  'guru',
  'ninja',
  'rockstar',
  'proven track record',
  'detail-oriented',
  'team player',
  'hard-working',
  'go-getter'
]
// A hyphen may be a space, and the word must stand alone.
const BANNED_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${BANNED.map((w) => w.replace(/[-\s]/g, '[-\\s]')).join('|')})(?![\\p{L}\\p{N}])`,
  'iu'
)

/** True when the text carries a summary adjective that says nothing a record shows. */
export function hasBannedWord(text: string): boolean {
  return BANNED_RE.test(text.normalize('NFKC').replace(/[‐-―−]/g, '-'))
}
