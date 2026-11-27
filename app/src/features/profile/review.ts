import type { Rec } from '../../model/types'
import { wordsOf } from '../../honesty/checks'
import { titleOf } from '../../domain/labels'

/** Facts that "Confirm all" may confirm: not yet confirmed, and in the source's own words. A reworded fact is confirmed one by one. */
export function bulkConfirmable(recs: Rec[]): Rec[] {
  return recs.filter((r) => r.prov.review === 'unreviewed' && !r.prov.changed)
}

/** Facts not yet confirmed that Claude reworded, so "Confirm all" leaves them out. */
export function reworded(recs: Rec[]): Rec[] {
  return recs.filter((r) => r.prov.review === 'unreviewed' && r.prov.changed)
}

/** The words of a fact that are not in its quote, in order, each once: what the person should check first. */
export function wordsNotInQuote(rec: Rec): string[] {
  const quote = new Set(wordsOf(rec.prov.quote))
  const out: string[] = []
  for (const w of wordsOf(titleOf(rec))) if (!quote.has(w) && !out.includes(w)) out.push(w)
  return out
}
