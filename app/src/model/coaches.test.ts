// The coaches collection (#519, PRD v2.5 6.4): its schema, the reserved built-in ids, the limit, backups and wipe.
import { describe, expect, it } from 'vitest'
import { MAX_OWN_COACHES } from '../runtime/limits'
import { localRuntime } from '../runtime/local'
import { exportBackup, importBackup } from './backup'
import { FullError } from './errors'
import { createRepo } from './repo'
import { CoachSchema } from './schemas'
import { COACH_TOOL_GROUPS, isBuiltInCoach, type Coach } from './types'

const AT = '2026-12-03T10:00:00.000Z'
const OWN: Coach = {
  id: 'coach_sysdesign',
  name: 'System design prep',
  purpose: 'Practices system design at senior level. Asks for requirements, scale and trade-offs first.',
  voice: { preset: 'peer', words: 'Talk to me like a staff engineer doing a mock loop, not a teacher.' },
  charter: 'Start every question by asking me for the requirements.',
  toolGroups: ['interview', 'learn', 'jobs'],
  reads: ['profile', 'jobs', 'learning'],
  enabled: true,
  schedule: { every: 'weekly', day: 4, time: '08:00' },
  updatedAt: AT
}
const EDITED: Coach = {
  id: 'networking',
  builtIn: true,
  name: 'Networking coach',
  purpose: 'Outreach plans, contacts, drafts',
  voice: { preset: 'direct' },
  charter: 'A search run as a pipeline.',
  toolGroups: ['profile', 'jobs', 'network', 'drafts'],
  reads: ['profile', 'jobs', 'network'],
  enabled: false,
  updatedAt: AT
}
const own = (n: number): Coach => ({ ...OWN, id: `coach_${n}`, name: `Coach ${n}` })

describe('the coach schema', () => {
  it('takes a coach of the person’s own and an edited built-in one', () => {
    expect(CoachSchema.parse(OWN)).toEqual(OWN)
    expect(CoachSchema.parse(EDITED)).toEqual(EDITED)
    expect(CoachSchema.parse({ ...OWN, schedule: { every: 'daily', time: '23:59' } }).schedule?.every).toBe('daily')
  })

  it.each([
    ['a built-in id on a coach of the person’s own', { ...OWN, id: 'career' }],
    ['builtIn on an id that isn’t built in', { ...OWN, builtIn: true }],
    ['the Career coach turned off', { ...EDITED, id: 'career', enabled: false }],
    ['a one-letter name', { ...OWN, name: 'S' }],
    ['a name over 40 characters', { ...OWN, name: 'x'.repeat(41) }],
    ['what it’s for over 120 characters', { ...OWN, purpose: 'x'.repeat(121) }],
    ['own words over 300 characters', { ...OWN, voice: { preset: 'peer', words: 'x'.repeat(301) } }],
    ['an unknown preset', { ...OWN, voice: { preset: 'stern' } }],
    ['a charter over 1,500 characters', { ...OWN, charter: 'x'.repeat(1501) }],
    ['no tool group', { ...OWN, toolGroups: [] }],
    ['an unknown tool group', { ...OWN, toolGroups: ['email'] }],
    ['reading the private collection', { ...OWN, reads: ['private'] }],
    ['a day past Saturday', { ...OWN, schedule: { every: 'weekly', day: 7, time: '08:00' } }],
    ['a time that isn’t HH:MM', { ...OWN, schedule: { every: 'daily', time: '9am' } }],
    ['four starters', { ...OWN, starters: ['a', 'b', 'c', 'd'] }]
  ])('refuses %s', (_, bad) => {
    expect(CoachSchema.safeParse(bad).success).toBe(false)
  })

  it('knows the built-in ids, and offers every tool group', () => {
    expect(['career', 'skill', 'interview', 'networking', 'offer'].every(isBuiltInCoach)).toBe(true)
    expect(isBuiltInCoach('coach_sysdesign')).toBe(false)
    expect(CoachSchema.safeParse({ ...OWN, toolGroups: [...COACH_TOOL_GROUPS] }).success).toBe(true)
  })
})

describe('the coaches collection', () => {
  it('keeps coaches, with a rev, and refuses an 11th of the person’s own', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.coaches.put(EDITED)
    for (let n = 0; n < MAX_OWN_COACHES; n++) await repo.coaches.put(own(n))
    expect(await repo.coaches.get('networking')).toEqual({ ...EDITED, rev: 1 })
    await expect(repo.coaches.put(own(MAX_OWN_COACHES))).rejects.toBeInstanceOf(FullError)
    // Editing one already kept, or a built-in one, is not a new one of their own.
    const kept = (await repo.coaches.get('coach_0'))!
    expect(await repo.coaches.put({ ...kept, name: 'Coach zero' })).toBe(2)
    expect(await repo.coaches.put({ ...EDITED, id: 'offer' })).toBe(1)
    await repo.coaches.remove('coach_0')
    expect(await repo.coaches.put(own(MAX_OWN_COACHES))).toBe(1)
  })

  it('a backup holds them, a restore puts them back, one without them restores none, and wipe removes them', async () => {
    const from = createRepo(localRuntime().store)
    await from.coaches.put(OWN)
    await from.coaches.put(EDITED)
    const json = await exportBackup(from)
    expect(JSON.parse(json)).toMatchObject({ schema: 4, coaches: [{ id: 'coach_sysdesign' }, { id: 'networking' }] })
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.coaches.get('coach_sysdesign')).toEqual({ ...OWN, rev: 1 })
    expect(await to.coaches.get('networking')).toEqual({ ...EDITED, rev: 1 })
    await importBackup(to, await exportBackup(createRepo(localRuntime().store)))
    expect(await to.coaches.all()).toEqual([])
    await from.wipe()
    expect(await from.coaches.all()).toEqual([])
  })

  it('a backup holding a coach that doesn’t fit is bad-json, and nothing changes', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.coaches.put(OWN)
    const file = JSON.parse(await exportBackup(repo))
    file.coaches[0].id = 'skill'
    expect(await importBackup(repo, JSON.stringify(file))).toEqual({ ok: false, reason: 'bad-json' })
    expect(await repo.coaches.all()).toEqual([{ ...OWN, rev: 1 }])
  })
})
