import type { CoachDefinition } from '../../ai/context'
import { ALWAYS, TOOL_GROUPS, groupsAllowed } from '../../ai/tools'
import {
  BUILT_IN_COACHES,
  isBuiltInCoach,
  type BuiltInCoachId,
  type Coach,
  type CoachId,
  type CoachToolGroup
} from '../../model/types'
import { CAREER_COACH } from './career'
import {
  CAREER,
  CAREER_HELLO,
  CAREER_LEADS,
  CAREER_SCOPE,
  INTERVIEW,
  INTERVIEW_HELLO,
  INTERVIEW_LEADS,
  INTERVIEW_SCOPE,
  INTERVIEW_STARTERS,
  NETWORKING,
  NETWORKING_HELLO,
  NETWORKING_LEADS,
  NETWORKING_SCOPE,
  NETWORKING_STARTERS,
  OFFER,
  OFFER_HELLO,
  OFFER_LEADS,
  OFFER_SCOPE,
  OFFER_STARTERS,
  SKILL,
  SKILL_HELLO,
  SKILL_LEADS,
  SKILL_SCOPE,
  SKILL_STARTERS
} from './copy'
import { INTERVIEW_COACH } from './interview'
import { NETWORKING_COACH } from './networking'
import { OFFER_COACH } from './offer'
import { SKILL_COACH } from './skill'

/**
 * The built-in coaches' generated definitions (#332), by id. The chat feature passes one to the turn builder
 * (ai/context.ts), since ai/ can't import features/.
 */
export const DEFINITIONS: Record<BuiltInCoachId, CoachDefinition> = {
  career: CAREER_COACH,
  skill: SKILL_COACH,
  interview: INTERVIEW_COACH,
  networking: NETWORKING_COACH,
  offer: OFFER_COACH
}

/**
 * The rules every built-in coach keeps after its own (scripts/build-coaches.mjs SHARED). A coach of the person's own
 * keeps them too.
 */
export const SHARED_RULES: readonly string[] = CAREER_COACH.rules.filter((r) =>
  Object.values(DEFINITIONS).every((d) => d.rules.includes(r))
)

const groupsOf = (id: BuiltInCoachId): CoachToolGroup[] => groupsAllowed(DEFINITIONS[id].tools)

const builtIn = (
  id: BuiltInCoachId,
  name: string,
  purpose: string,
  hello: string,
  starters: string[],
  preset: Coach['voice']['preset'],
  reads: Coach['reads']
): Coach => ({
  id,
  builtIn: true,
  name,
  purpose,
  voice: { preset },
  charter: '',
  toolGroups: groupsOf(id),
  reads,
  enabled: true,
  hello,
  starters,
  updatedAt: ''
})

/**
 * Each built-in coach's default record (PRD v2.5 6.4): what the person sees and may edit. It is stored only once they
 * edit it; the generated definition stays its text for Claude.
 */
export const BUILT_IN: Record<BuiltInCoachId, Coach> = {
  career: builtIn('career', CAREER, CAREER_SCOPE, CAREER_HELLO, [], 'warm', [
    'profile',
    'jobs',
    'network',
    'learning',
    'offers'
  ]),
  // Folded into the Career coach in 2.0 (#304), and its own coach again in 2.1 (#444). A stored 2.0 one still opens.
  skill: builtIn('skill', SKILL, SKILL_SCOPE, SKILL_HELLO, SKILL_STARTERS, 'warm', ['profile', 'jobs', 'learning']),
  interview: builtIn('interview', INTERVIEW, INTERVIEW_SCOPE, INTERVIEW_HELLO, INTERVIEW_STARTERS, 'direct', [
    'profile',
    'jobs'
  ]),
  networking: builtIn('networking', NETWORKING, NETWORKING_SCOPE, NETWORKING_HELLO, NETWORKING_STARTERS, 'direct', [
    'profile',
    'jobs',
    'network'
  ]),
  offer: builtIn('offer', OFFER, OFFER_SCOPE, OFFER_HELLO, OFFER_STARTERS, 'warm', ['profile', 'jobs', 'offers'])
}

/** What each built-in coach leads and hands over, for the info panel. */
export const LEADS: Record<BuiltInCoachId, string[]> = {
  career: CAREER_LEADS,
  skill: SKILL_LEADS,
  interview: INTERVIEW_LEADS,
  networking: NETWORKING_LEADS,
  offer: OFFER_LEADS
}

/**
 * Every coach, in the order the app lists them: the built-in ones (each as stored if the person edited it, else its
 * default), then the person's own by name. The Career coach is always on.
 */
export function coachesWith(stored: readonly Coach[]): Coach[] {
  const byId = new Map(stored.map((c) => [c.id, c]))
  const builtIns = BUILT_IN_COACHES.map((id) => {
    const c = byId.get(id) ?? BUILT_IN[id]
    return id === 'career' && !c.enabled ? { ...c, enabled: true } : c
  })
  const own = stored.filter((c) => !isBuiltInCoach(c.id)).sort((a, b) => a.name.localeCompare(b.name))
  return [...builtIns, ...own]
}

/** FNV-1a (32-bit) of the text from a seed, as 8 hex characters. */
const fnv = (text: string, seed: number) => {
  let h = seed
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}
/** 16 hex characters, as the generated definitions' hash, so a message says which version of a coach wrote it. */
const hashOf = (x: unknown) => {
  const text = JSON.stringify(x)
  return fnv(text, 0x811c9dc5) + fnv(text, 0x050c5d1f)
}

const inGroups = (groups: readonly CoachToolGroup[]) => new Set<string>(groups.flatMap((g) => TOOL_GROUPS[g]))

/**
 * A stored coach's definition. An edited built-in coach keeps its generated text and rules, under its name, with the
 * tools of the groups it may now use. A person's own coach keeps the shared rules and every tool of its groups. How
 * the person's description (purpose, voice, charter) reaches Claude is PRD v2.5 6.3.
 */
function storedDefinition(c: Coach): CoachDefinition {
  const groups = inGroups(c.toolGroups)
  if (isBuiltInCoach(c.id)) {
    const base = DEFINITIONS[c.id]
    const had = groupsAllowed(base.tools)
    const added = c.toolGroups.filter((g) => !had.includes(g)).flatMap((g) => TOOL_GROUPS[g])
    const def = {
      id: c.id,
      role: c.name,
      voice: base.voice,
      rules: base.rules,
      tools: [...new Set([...base.tools.filter((t) => groups.has(t) || ALWAYS.includes(t)), ...added])],
      groups: (base.groups ?? []).filter((g) => c.toolGroups.includes(g))
    }
    return { ...def, hash: hashOf([base.hash, c]) }
  }
  const def = {
    id: c.id,
    role: c.name,
    voice: '',
    rules: [...SHARED_RULES],
    tools: [...ALWAYS, ...groups],
    groups: [...c.toolGroups]
  }
  return { ...def, hash: hashOf([def, c]) }
}

/**
 * A coach's definition (PRD v2.5 6.4): the stored coach, then the built-in default, then the Career coach, for an id
 * whose coach is gone.
 */
export function definitionOf(id: CoachId, stored: readonly Coach[] = []): CoachDefinition {
  const c = stored.find((x) => x.id === id)
  if (c) return storedDefinition(c)
  return isBuiltInCoach(id) ? DEFINITIONS[id] : CAREER_COACH
}
