// The coach records (#519, PRD v2.5 6.4): built-in defaults, the list, and definitionOf over stored coaches.
import { describe, expect, it } from 'vitest'
import { SHARED } from '../../../scripts/build-coaches.mjs'
import { GROUP_NAMES, TOOL_GROUPS, groupsAllowed } from '../../ai/tools'
import { createRepo } from '../../model/repo'
import { CoachSchema } from '../../model/schemas'
import { BUILT_IN_COACHES, COACH_TOOL_GROUPS, type Coach } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import { BUILT_IN, DEFINITIONS, SHARED_RULES, coachesWith, definitionOf } from './coaches'
import { coachesStore, loadCoaches, storedCoaches } from './coachesStore'
import { CAREER, NETWORKING_HELLO, NETWORKING_STARTERS, OFFER_SCOPE } from './copy'

const AT = '2026-12-03T10:00:00.000Z'
const OWN: Coach = {
  id: 'coach_comp',
  name: 'Comp and levels',
  purpose: 'Explains levels and total compensation.',
  voice: { preset: 'direct' },
  charter: 'Figures only from me and the posting.',
  toolGroups: ['offers', 'jobs'],
  reads: ['profile', 'jobs', 'offers'],
  enabled: true,
  updatedAt: AT
}

describe('the built-in coaches’ default records', () => {
  it('hold the screen data the chat showed, and each fits the schema once it has a time', () => {
    expect(Object.keys(BUILT_IN)).toEqual([...BUILT_IN_COACHES])
    expect(BUILT_IN.career).toMatchObject({ id: 'career', builtIn: true, name: CAREER, enabled: true, starters: [] })
    expect(BUILT_IN.networking).toMatchObject({ hello: NETWORKING_HELLO, starters: NETWORKING_STARTERS })
    expect(BUILT_IN.offer.purpose).toBe(OFFER_SCOPE)
    for (const c of Object.values(BUILT_IN))
      expect(CoachSchema.safeParse({ ...c, updatedAt: AT }).success, c.id).toBe(true)
  })

  it('may use the groups that hold a tool on the generated definition’s list', () => {
    expect(BUILT_IN.networking.toolGroups).toEqual(['profile', 'jobs', 'network', 'drafts'])
    for (const id of BUILT_IN_COACHES) expect(BUILT_IN[id].toolGroups).toEqual(groupsAllowed(DEFINITIONS[id].tools))
  })

  it('name the same tool groups as the registry', () => {
    expect([...COACH_TOOL_GROUPS]).toEqual(GROUP_NAMES)
  })
})

describe('coachesWith', () => {
  it('lists the built-in coaches in order, as stored when edited, then the person’s own by name', () => {
    const edited: Coach = { ...BUILT_IN.skill, name: 'Learning coach', enabled: false, updatedAt: AT }
    const zed: Coach = { ...OWN, id: 'coach_zed', name: 'Zed prep' }
    const list = coachesWith([zed, OWN, edited])
    expect(list.map((c) => c.id)).toEqual([...BUILT_IN_COACHES, 'coach_comp', 'coach_zed'])
    expect(list[1]).toBe(edited)
    expect(coachesWith([])).toEqual(Object.values(BUILT_IN))
  })

  it('keeps the Career coach on', () => {
    const off = { ...BUILT_IN.career, enabled: false, updatedAt: AT }
    expect(coachesWith([off])[0].enabled).toBe(true)
  })
})

describe('definitionOf', () => {
  it('is the built-in definition when nothing is stored, and the Career coach for an id whose coach is gone', () => {
    expect(definitionOf('offer')).toBe(DEFINITIONS.offer)
    expect(definitionOf('offer', [OWN])).toBe(DEFINITIONS.offer)
    expect(definitionOf('coach_deleted')).toBe(DEFINITIONS.career)
  })

  it('reads an edited built-in coach: its name, the generated text and rules, and the tools of its groups', () => {
    const base = DEFINITIONS.networking
    const edited: Coach = {
      ...BUILT_IN.networking,
      name: 'Pipeline coach',
      toolGroups: ['jobs', 'network', 'learn'],
      updatedAt: AT
    }
    const def = definitionOf('networking', [edited])
    expect(def).toMatchObject({ id: 'networking', role: 'Pipeline coach', voice: base.voice, rules: base.rules })
    // Drafts went, so draftMessage goes; learn came, with all its tools; handOver, in no group, stays.
    expect(def.tools).not.toContain('draftMessage')
    expect(def.tools).toEqual(expect.arrayContaining(['listContacts', 'getJob', 'handOver', ...TOOL_GROUPS.learn]))
    expect(def.groups).toEqual(['network'])
    expect(def.hash).toMatch(/^[0-9a-f]{16}$/)
    expect(def.hash).not.toBe(base.hash)
    expect(definitionOf('networking', [{ ...edited, charter: 'Brief.' }]).hash).not.toBe(def.hash)
  })

  it('reads a coach of the person’s own: the shared rules, every tool of its groups and handOver', () => {
    const def = definitionOf('coach_comp', [OWN])
    expect(def).toMatchObject({ id: 'coach_comp', role: 'Comp and levels', rules: [...SHARED], groups: OWN.toolGroups })
    expect(def.tools.sort()).toEqual(['handOver', ...TOOL_GROUPS.offers, ...TOOL_GROUPS.jobs].sort())
    expect(def.hash).toBe(definitionOf('coach_comp', [{ ...OWN }]).hash)
  })

  it('the shared rules are the build script’s, in its order', () => {
    expect(SHARED_RULES).toEqual(SHARED)
  })
})

describe('loadCoaches', () => {
  it('reads the stored coaches, leaving out one that doesn’t fit, and keeps them when a read fails', async () => {
    const store = localRuntime().store
    const repo = createRepo(store)
    await repo.coaches.put(OWN)
    await store.put('coaches', 'coach_bad', { ...OWN, id: 'coach_bad', toolGroups: ['email'] })
    await loadCoaches(repo)
    expect(storedCoaches().map((c) => c.id)).toEqual(['coach_comp'])
    await loadCoaches({ ...repo, coaches: { ...repo.coaches, all: () => Promise.reject(new Error('offline')) } })
    expect(storedCoaches().map((c) => c.id)).toEqual(['coach_comp'])
    coachesStore.setState({ stored: [] })
  })
})
