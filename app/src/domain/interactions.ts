// A log entry from the person's own words (PRD v2.5 7.2, #525): "I had coffee with Priya today" offers to log a call
// or coffee with the contact Priya, as a card the person saves. Code reads it; Claude never sees the contact's name.
import type { Contact, Id, InteractionKind } from '../model/types'

/** What code read: which contact, what happened and on which day ('YYYY-MM-DD'). */
export interface ProposedInteraction {
  contactId: Id
  kind: InteractionKind
  date: string
}

// What happened, in the past tense only, so "Should I message Priya?" is not read as done. The first that matches
// wins: a thank-you or a referral is also a message, and a reply is not one the person sent.
const KINDS: [InteractionKind, RegExp][] = [
  ['thanks', /\b(thanked|sent (\S+ ){0,3}(a |my )?thank[- ]?you|sent (\S+ ){0,3}(my )?thanks)\b/i],
  ['referral', /\b(referred me|submitted (a |my |the )?referral|put (in )?(a |my )?referral)\b/i],
  ['intro', /\b(introduced me|made (an |the )?intro(duction)?|put me in touch)\b/i],
  ['replied', /\b(replied|wrote back|got back to me|responded)\b/i],
  [
    'call',
    /\b((had|got|grabbed) (a |an )?(coffee|lunch|call|video call|chat|zoom)|called|spoke|talked|chatted|met)\b/i
  ],
  [
    'messaged',
    /\b(messaged|emailed|texted|pinged|dm'?ed|wrote to|reached out|sent (\S+ ){0,3}(a |an )?(message|note|email|dm))\b/i
  ]
]

const prevDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

const foldName = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const has = (text: string, words: string) => new RegExp(`(^|[^\\p{L}])${escape(words)}($|[^\\p{L}])`, 'u').test(text)

/** The one saved contact the words name: by full name, else by a first name only one contact has. */
function contactIn(text: string, contacts: Contact[]): Contact | null {
  const folded = foldName(text)
  const full = contacts.filter((c) => has(folded, foldName(c.name)))
  if (full.length) return full.length === 1 ? full[0] : null
  // A first name must be written with its capital, so "will" is never Will.
  const first = (c: Contact) => c.name.trim().split(/\s+/)[0] ?? ''
  const named = contacts.filter((c) => first(c).length > 1 && has(text, first(c)))
  const firsts = new Set(named.map((c) => foldName(first(c))))
  const all = contacts.filter((c) => firsts.has(foldName(first(c))))
  return named.length && firsts.size === 1 && all.length === 1 ? named[0] : null
}

/**
 * The interaction the person told of in their own words, with a contact they added: or null when they asked something,
 * named no one saved (or more than one), or said nothing code can read as done. The day is today, or yesterday when
 * they said so.
 */
export function proposeInteraction(words: string, contacts: Contact[], today: string): ProposedInteraction | null {
  const text = words.replace(/\s+/g, ' ').trim()
  if (!text || text.endsWith('?')) return null
  const kind = KINDS.find(([, re]) => re.test(text))?.[0]
  if (!kind) return null
  const c = contactIn(text, contacts)
  if (!c) return null
  return { contactId: c.id, kind, date: /\byesterday\b/i.test(text) ? prevDay(today) : today }
}
