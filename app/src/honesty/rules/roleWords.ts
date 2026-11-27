import { recordText, wordsOf } from '../text'
import type { LineRule } from './rule'

// Titles and seniority. Each is checked wherever it stands in a line, in any case, against the wording of the records the line rests on:
// being an ordinary word, or a skill's name, never makes one safe. A plural counts as the same word; "managed" and "management" are not role words.
// "co-founder", "co founder" and "cofounder" are one role; so are "vp" and "vice president" (and neither is "president").
const ROLE_WORDS = new Set([
  'director',
  'founder',
  'cofounder',
  'chief',
  'president',
  'principal',
  'manager',
  'executive',
  'officer'
])
const roleForm = (w: string) =>
  w === 'vps' ? 'vp' : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
export function rolesIn(words: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const next = words[i + 1] !== undefined ? roleForm(words[i + 1]) : ''
    const f = roleForm(w)
    if (w === 'co' && next === 'founder') {
      out.push('cofounder')
      i++
    } else if (w === 'vice' && next === 'president') {
      out.push('vice president')
      i++
    } else if (f === 'vp') out.push('vice president')
    else if (ROLE_WORDS.has(f)) out.push(f)
    else if (w === 'head' && words[i + 1] === 'of') out.push('head of')
  }
  return out
}

/** The words plus the other spellings of the same role: co-founder and cofounder, vp and vice president. */
export function roleSpellings(words: string[]): string[] {
  const out = [...words]
  const has = new Set(words)
  if (has.has('cofounder') || has.has('cofounders')) out.push('co', 'founder', 'founders')
  if (words.some((w, i) => w === 'co' && /^founders?$/.test(words[i + 1] ?? ''))) out.push('cofounder', 'cofounders')
  if (has.has('vp') || has.has('vps')) out.push('vice', 'president', 'presidents')
  if (words.some((w, i) => w === 'vice' && /^presidents?$/.test(words[i + 1] ?? ''))) out.push('vp', 'vps')
  return out
}

/** Every title or seniority word in a line is one that the records it rests on, or its extra records (its position), have. */
export const rolesRule: LineRule = ({ line, recs, byId, context }) => {
  const owned = [
    ...recs,
    ...(context?.extraIds ?? []).flatMap((id) => {
      const r = byId.get(id)
      return r ? [r] : []
    })
  ]
  const ownRoles = new Set(owned.flatMap((r) => rolesIn(wordsOf(recordText(r)))))
  const role = rolesIn(wordsOf(line.text)).find((w) => !ownRoles.has(w))
  if (role) return { ok: false, problem: 'term-not-in-records', term: role }
}
