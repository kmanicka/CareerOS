import { expect, it } from 'vitest'
import { NAV } from './nav'

it('lists Today, Profile, Targets, Feedback, Settings in order, each with a hash and an icon', () => {
  expect(NAV.map((n) => [n.id, n.label, n.hash])).toEqual([
    ['today', 'Today', '#/today'],
    ['profile', 'Profile', '#/profile'],
    ['targets', 'Jobs', '#/targets'],
    ['feedback', 'Feedback', '#/feedback'],
    ['settings', 'Settings', '#/settings']
  ])
  for (const n of NAV) expect(n.icon).toBeTruthy()
})
