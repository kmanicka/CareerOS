import type { Id, Position, Rec } from '../model/types'
import { checkProse } from './checks'
import { lineContext } from './resumeLines'
import type { LineFailure } from './rules'

// "Your words": the person may describe a real fact in a new field's words, but not add facts to it (decision 2 of the
// 2026-11-27 review). Ordinary words are free; every figure, spelled-out number, name and role or seniority word must
// already be in the fact it describes, or in that fact's position. None of this calls Claude.

/** The fact a bridge describes, and its position: what the bridge may name. */
function evidenceFor(original: Rec, byId: Map<Id, Rec>): Rec[] {
  const pos = original.kind === 'achievement' && original.positionId ? byId.get(original.positionId) : undefined
  const own =
    original.kind === 'position'
      ? [...byId.values()].filter((r) => r.kind === 'achievement' && r.positionId === original.id && !r.bridgeOf)
      : []
  return [original, ...(pos ? [pos] : []), ...own].filter((r) => r.prov.review !== 'rejected')
}

/** The first problem with describing `original` in these words, or undefined when they add nothing to it. */
export function checkBridge(text: string, original: Rec, byId: Map<Id, Rec>): LineFailure | undefined {
  return checkProse(text, evidenceFor(original, byId), lineContext(byId))
}

/** The first problem with a plain-words title for a position: it may name only what the position and its achievements do. */
export function checkPlainTitle(text: string, position: Position, byId: Map<Id, Rec>): LineFailure | undefined {
  return checkProse(text, evidenceFor(position, byId), lineContext(byId))
}
