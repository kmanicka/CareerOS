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
  'officer',
  // #453: a chair is a role ("staff" is a level only before a title, below).
  'chair',
  'chairman',
  'chairwoman',
  'chairperson'
])
// Chief-officer short forms, in any case (#453: "you were the cto"): each reads as "chief".
const CHIEF = new Set(['ceo', 'cto', 'cfo', 'coo', 'cpo', 'cmo', 'cio', 'cso', 'cro', 'ciso'])
// "Ran into", "ran out" and "ran over" are not running a team.
// "Staff engineer" is a level; "140 staff" and "staff training" are people (#453).
const STAFF_TITLE =
  /^(?:engineers?|software|product|designers?|scientists?|analysts?|data|ml|developers?|architects?|researchers?)$/
// "Ran" claims ownership when what follows is a team, a unit or a programme, not "ran the weekly review" (#453).
const RAN_WHAT =
  /^(?:teams?|departments?|org|organi[sz]ations?|divisions?|groups?|functions?|units?|programs?|programmes?|migrations?|squads?|offices?|business|p&l|operations|sections?|sites?|launch(?:es)?)$/
const RAN_VERB = new Set(['into', 'out', 'over', 'across', 'late', 'short', 'low'])
const roleForm = (w: string) =>
  w === 'vps' ? 'vp' : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
// Seniority and ownership words that inflate a line as much as a title does. Each form maps to one word, so a record
// that says "Led" supports a line that says "Lead", and one that says "Helped" supports neither.
const SENIORITY: Record<string, string> = {
  lead: 'lead',
  led: 'lead',
  leading: 'lead',
  senior: 'senior',
  sole: 'sole',
  solely: 'sole',
  owned: 'own',
  owner: 'own',
  owners: 'own',
  architect: 'architect',
  architects: 'architect',
  architected: 'architect',
  headed: 'head',
  // Ownership verbs that say as much as "led" (#347: "Make this line stronger" turning "Helped" into "drove").
  drove: 'lead',
  driven: 'lead',
  spearhead: 'lead',
  spearheads: 'lead',
  spearheaded: 'lead',
  spearheading: 'lead',
  championed: 'lead',
  orchestrated: 'lead',
  masterminded: 'lead',
  // #453: more verbs that claim ownership of the work.
  directed: 'lead',
  directing: 'lead',
  oversaw: 'lead',
  oversee: 'lead',
  oversees: 'lead',
  overseeing: 'lead',
  overseen: 'lead',
  pioneered: 'lead',
  pioneering: 'lead',
  chaired: 'chair',
  chairing: 'chair',
  cofounded: 'cofounder',
  founded: 'founder',
  founding: 'founder'
}

// "Head off", "head up" or "head to" is a verb, not a title.
const HEAD_VERB = new Set(['off', 'up', 'out', 'back', 'home', 'to', 'toward', 'towards', 'into', 'over', 'count'])

function rolesIn(words: string[]): string[] {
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
    else if (CHIEF.has(f)) out.push('chief')
    else if (w === 'in' && words[i + 1] === 'charge') {
      out.push('in charge')
      i++
    } else if (w === 'staff' && STAFF_TITLE.test(words[i + 1] ?? '')) out.push('staff')
    else if (
      w === 'ran' &&
      !RAN_VERB.has(words[i + 1] ?? '') &&
      words.slice(i + 1, i + 4).some((x) => RAN_WHAT.test(x))
    )
      out.push('ran')
    else if (ROLE_WORDS.has(f)) out.push(f)
    else if (w === 'head' && words[i + 1] === 'of') out.push('head of')
    else if (w === 'head' && !HEAD_VERB.has(words[i + 1] ?? '')) out.push('head')
    else if (SENIORITY[w]) out.push(SENIORITY[w])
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

// "Sales-led", "product-led" and "self-owned" describe a thing, not the person's rank.
// "Lead with" (put first) is advice, not rank: "lead with your SQL work" (#452).
const compounds = (text: string) =>
  text
    .replace(/[-‐‑–](?:led|lead|leading|owned|founded|founding)(?![\p{L}\p{N}])/giu, ' ')
    .replace(/\blead(?:s|ing)?\s+with\b/giu, ' ')
/** The title, seniority and ownership words in a text, one form each (see SENIORITY). */
export const rolesOf = (text: string) => rolesIn(wordsOf(compounds(text)))

/** Every title or seniority word in a line is one that the records it rests on, or its extra records (its position), have. */
export const rolesRule: LineRule = (line, recs, extra) => {
  const ownRoles = new Set([...recs, ...extra].flatMap((r) => rolesOf(recordText(r))))
  const role = rolesOf(line.text).find((w) => !ownRoles.has(w))
  if (role) return { problem: 'term-not-in-records', term: role }
}
