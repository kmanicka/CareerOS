import { describe, expect, it } from 'vitest'
import { parseRoute } from './router'

describe('parseRoute', () => {
  it.each([
    ['', { name: 'today' }],
    ['#', { name: 'today' }],
    ['#/', { name: 'today' }],
    ['#/today', { name: 'today' }],
    ['#/profile', { name: 'profile' }],
    ['#/targets', { name: 'targets' }],
    ['#/feedback', { name: 'feedback' }],
    ['#/settings', { name: 'settings' }],
    ['#/start', { name: 'start' }],
    ['#/gallery', { name: 'gallery' }],
    ['#/targets/tgt_abc', { name: 'target', id: 'tgt_abc' }],
    ['#/targets/a%20b', { name: 'target', id: 'a b' }],
    ['#/profile?add=Led%20pricing', { name: 'profile', add: 'Led pricing' }],
    ['#/profile?add=', { name: 'profile' }],
    ['#/profile?add=%E0%A4%A', { name: 'profile' }]
  ])('%s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route)
  })

  it.each(['#/nope', '#/targets/', '#/targets/a/b', '#/targets/%E0%A4%A', '#/targets/%', '#profile', '#/profile/x'])(
    'resolves %s to Today without throwing',
    (hash) => {
      expect(parseRoute(hash)).toEqual({ name: 'today' })
    }
  )
})
