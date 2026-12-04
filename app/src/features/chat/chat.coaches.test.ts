// The chat's coaches come from their records (#519, PRD v2.5 6.4): built-in defaults, edits and the person's own.
import { afterEach, describe, expect, it } from 'vitest'
import type { Coach } from '../../model/types'
import { BUILT_IN, coachesStore } from '../coaches'
import { coachFrom, coachOf, enabledCoaches, prepHandsOverTo } from './coaches'
import { CAREER, CAREER_LEADS, INTERVIEW_STARTERS, NETWORKING } from './copy'

const AT = '2026-12-03T10:00:00.000Z'
const OWN: Coach = {
  id: 'coach_recruiter',
  name: 'recruiter screen',
  purpose: 'Practices the recruiter call.',
  voice: { preset: 'peer' },
  charter: '',
  toolGroups: ['interview', 'jobs'],
  reads: ['profile', 'jobs'],
  enabled: true,
  updatedAt: AT
}
const stored = (...coaches: Coach[]) => coachesStore.setState({ stored: coaches })

afterEach(() => stored())

describe('the chat’s coaches', () => {
  it('with nothing stored, are the five built-in coaches as before', () => {
    expect(enabledCoaches().map((c) => c.id)).toEqual(['career', 'skill', 'interview', 'networking', 'offer'])
    expect(coachOf('career')).toMatchObject({ name: CAREER, initial: 'C', leads: CAREER_LEADS })
    expect(coachOf('interview').starters).toEqual(INTERVIEW_STARTERS)
    expect(coachOf('coach_gone').id).toBe('career')
  })

  it('show a coach of the person’s own, with its purpose as its hello and lead', () => {
    stored(OWN)
    expect(enabledCoaches().at(-1)?.id).toBe('coach_recruiter')
    expect(coachOf('coach_recruiter')).toMatchObject({
      name: 'recruiter screen',
      initial: 'R',
      scope: OWN.purpose,
      hello: OWN.purpose,
      leads: [OWN.purpose],
      starters: []
    })
    expect(coachFrom('coach_recruiter')).toBe('coach_recruiter')
  })

  it('leave out a coach turned off: it can’t start a conversation or take a prep hand-over', () => {
    stored({ ...BUILT_IN.networking, enabled: false, updatedAt: AT }, { ...OWN, enabled: false })
    expect(enabledCoaches().map((c) => c.id)).not.toContain('networking')
    expect(coachFrom('networking')).toBe('career')
    expect(coachFrom('coach_recruiter')).toBe('career')
    expect(prepHandsOverTo('interview')).toBeNull()
    // A message it wrote still names it.
    expect(coachOf('networking').name).toBe(NETWORKING)
  })
})
