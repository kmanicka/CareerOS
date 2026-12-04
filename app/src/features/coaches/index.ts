import { CAREER_COACH } from './career'
import { INTERVIEW_COACH } from './interview'
import { NETWORKING_COACH } from './networking'
import { OFFER_COACH } from './offer'
import { SKILL_COACH } from './skill'
export { INTERVIEWER_CARES } from './interviewers'

/**
 * The coaches' fixed definitions (#332), by the id the display data in features/chat/coaches.ts uses. The chat feature
 * passes one to the turn builder (ai/context.ts), since ai/ can't import features/.
 */
export const DEFINITIONS = {
  career: CAREER_COACH,
  skill: SKILL_COACH,
  interview: INTERVIEW_COACH,
  networking: NETWORKING_COACH,
  offer: OFFER_COACH
} as const

/** A coach's definition by its id; a coach whose definition isn't built yet is answered by the Career coach. */
export const definitionOf = (id: string) => DEFINITIONS[id as keyof typeof DEFINITIONS] ?? CAREER_COACH

export { CoachesScreen } from './CoachesScreen'
