import { expect, it } from 'vitest'
import { BAR_PAGES, NAV, fromClaudeCount } from './nav'

it('lists Today, Jobs, Network, Learn, Coaches, Profile, Settings in order, each with a hash and an icon', () => {
  expect(NAV.map((n) => [n.id, n.label, n.hash])).toEqual([
    ['today', 'Today', '#/today'],
    ['targets', 'Jobs', '#/targets'],
    ['network', 'Network', '#/network'],
    ['learn', 'Learn', '#/learn'],
    ['coaches', 'Coaches', '#/coaches'],
    ['profile', 'Profile', '#/profile'],
    ['settings', 'Settings', '#/settings']
  ])
  for (const n of NAV) expect(n.icon).toBeTruthy()
})

it('puts Today, Jobs, Network and Learn in the bottom bar and the rest under More', () => {
  expect(NAV.slice(0, BAR_PAGES).map((n) => n.label)).toEqual(['Today', 'Jobs', 'Network', 'Learn'])
  expect(NAV.slice(BAR_PAGES).map((n) => n.label)).toEqual(['Coaches', 'Profile', 'Settings'])
})

it('shows the count from Claude only when there is one, stopping at 99+, and says the full number', () => {
  expect(fromClaudeCount(null)).toBeNull()
  expect(fromClaudeCount(0)).toBeNull()
  expect(fromClaudeCount(3)).toEqual({ shown: '3', said: '3 new from Claude' })
  expect(fromClaudeCount(99)).toEqual({ shown: '99', said: '99 new from Claude' })
  expect(fromClaudeCount(120)).toEqual({ shown: '99+', said: '120 new from Claude' })
})
