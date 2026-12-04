import { describe, expect, it } from 'vitest'
import { parseRoute } from './router'

describe('parseRoute', () => {
  it.each([
    ['', { name: 'home' }],
    ['#', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/today', { name: 'today' }],
    ['#/profile', { name: 'profile' }],
    ['#/targets', { name: 'targets' }],
    ['#/jobs', { name: 'targets' }],
    ['#/network', { name: 'network' }],
    ['#/network/import', { name: 'networkImport' }],
    ['#/network/contact_a1', { name: 'contact', id: 'contact_a1' }],
    ['#/network/a%20b', { name: 'contact', id: 'a b' }],
    ['#/network/%E0%A4%A', { name: 'network' }],
    ['#/learn', { name: 'learn' }],
    ['#/coaches', { name: 'coaches' }],
    ['#/coaches/networking', { name: 'coach', id: 'networking' }],
    ['#/coaches/coach_a1', { name: 'coach', id: 'coach_a1' }],
    ['#/coaches/coach_a1/edit', { name: 'coachEdit', id: 'coach_a1' }],
    ['#/coaches/new', { name: 'coachEdit', id: null }],
    ['#/coaches/%E0%A4%A', { name: 'coaches' }],
    ['#/feedback', { name: 'settings', feedback: true }],
    ['#/settings?diagnostics', { name: 'settings', diagnostics: true }],
    ['#/settings', { name: 'settings' }],
    ['#/start', { name: 'start' }],
    ['#/gallery', { name: 'gallery' }],
    ['#/sample', { name: 'sample' }],
    ['#/permissions', { name: 'permissions' }],
    ['#/targets/tgt_abc', { name: 'target', id: 'tgt_abc' }],
    ['#/targets/a%20b', { name: 'target', id: 'a b' }],
    ['#/profile?add=Led%20pricing', { name: 'profile', add: 'Led pricing' }],
    ['#/profile?add=', { name: 'profile' }],
    ['#/profile?hand', { name: 'profile', hand: true }],
    ['#/profile?bridge=rec_1&for=SQL%20work', { name: 'profile', bridge: { id: 'rec_1', for: 'SQL work' } }],
    ['#/profile?bridge=rec_1', { name: 'profile', bridge: { id: 'rec_1' } }],
    ['#/profile?add=%E0%A4%A', { name: 'profile' }],
    ['#/c/new', { name: 'chat', id: null }],
    ['#/c/new?coach=skill', { name: 'chat', id: null, coach: 'skill' }],
    ['#/c/new?coach=coach_Ab9_x', { name: 'chat', id: null, coach: 'coach_Ab9_x' }],
    ['#/c/conv_abc', { name: 'chat', id: 'conv_abc' }],
    ['#/c/a%20b', { name: 'chat', id: 'a b' }],
    ['#/c/new?job=tgt_1', { name: 'chat', id: null, job: 'tgt_1' }],
    ['#/c/new?job=tgt_1&then=fit', { name: 'chat', id: null, job: 'tgt_1', fit: true }],
    ['#/c/new?job=tgt_1&then=follow-up', { name: 'chat', id: null, job: 'tgt_1', followUp: true }],
    ['#/c/new?job=tgt_1&then=flags', { name: 'chat', id: null, job: 'tgt_1', flags: true }],
    ['#/c/new?job=tgt_1&then=referral', { name: 'chat', id: null, job: 'tgt_1', referral: true }],
    ['#/c/new?coach=networking&note=contact_1', { name: 'chat', id: null, coach: 'networking', note: 'contact_1' }],
    ['#/profile?break', { name: 'profile', addBreak: true }],
    ['#/settings?data', { name: 'settings', data: true }]
  ])('%s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route)
  })

  it.each([
    '#/nope',
    '#/targets/',
    '#/targets/a/b',
    '#/targets/%E0%A4%A',
    '#/targets/%',
    '#profile',
    '#/profile/x',
    '#/c/',
    '#/c/%E0%A4%A',
    '#/c/a/b',
    '#/coaches/a/b',
    '#/network/a/b'
  ])('resolves %s to Today without throwing', (hash) => {
    expect(parseRoute(hash)).toEqual({ name: 'today' })
  })
})
