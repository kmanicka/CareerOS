// Types for scripts/build-coaches.mjs, which the coach tests import.
type Def = {
  id: string
  role: string
  voice: string
  rules: string[]
  tools: string[]
  groups: string[]
  cards: string[]
  hash: string
}
export function section(md: string, name: string): string
export const SHARED: string[]
export const CARDS: string[]
export const SKILL_TOOLS: string[]
export const INTERVIEW_TOOLS: string[]
export const NETWORKING_TOOLS: string[]
export const OFFER_TOOLS: string[]
export function toolNames(dir?: string): string[]
export function careerCoach(coachMd: string, recruiterMd: string, tools: string[]): Def
export function skillCoach(md: string, tools: string[]): Def
export function interviewCoach(coachMd: string, tools: string[]): Def
export function networkingCoach(agentMd: string, tools: string[]): Def
export function offerCoach(md: string, tools: string[]): Def
export const INTERVIEWER_FILES: string[]
export function interviewers(files: Record<string, string>): { id: string; cares: string }[]
export function render(def: unknown, name?: string, from?: string): string
export const NOT_CAREER: string[]
