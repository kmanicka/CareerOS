import type { Rec } from '../model/types'
import { checkChatSentence } from './claims'

// Claude's wording of a learning plan's steps (PRD v2.1 sections 6.5 and 7, #341). A step may be put in Claude's words,
// but it may not name a course, a provider or a link it has no source for, nor give a figure from memory, and it must
// pass the chat claim check. A step that fails keeps the fixed step.

/** A course, a provider, a certificate or a bootcamp: Claude has no source for any of them. */
const COURSES =
  /\b(?:courses?|coursera|udemy|edx|udacity|pluralsight|codecademy|datacamp|skillshare|khan academy|freecodecamp|linkedin learning|masterclass|bootcamps?|certificates?|certifications?|nanodegrees?|moocs?|webinars?|tutorials? (?:on|from|by)|youtube)\b/i
const LINK = /\bhttps?:\/\/|\bwww\.|\.(?:com|org|io|net|edu)\b/i

/** True when the text names a course, a provider, a certificate or a link: Claude has no source for any of them. */
export const namesCourseOrLink = (text: string) => COURSES.test(text) || LINK.test(text)

/** The step's wording if it holds, or null to keep the fixed step. */
export function checkPlanStep(text: string, records: Rec[]): string | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (!t || t.length > 300) return null
  if (namesCourseOrLink(t) || /\d/.test(t)) return null
  const r = checkChatSentence(t, { records, sent: new Set() })
  return r.ok && r.text ? r.text : null
}
