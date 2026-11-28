import { describe, expect, it } from 'vitest'
import { aRecord } from '../test/builders'
import { map } from '../test/lines'
import { checkLine } from './checks'
import { inspectLine, lineContext } from './resumeLines'

describe('role words', () => {
  const ach = aRecord('achievement', { id: 'a', text: 'Led pricing work', numbers: [] })
  const pos = aRecord('position', { id: 'p', organization: 'Northwind Labs', title: 'Senior Product Manager' })
  const founder = aRecord('position', { id: 'f', organization: 'Northwind Labs', title: 'Founder' })
  const skill = aRecord('skill', { id: 'k', name: 'Director' })
  const person = aRecord('person', { id: 'n', name: 'Jordan Rivera', headline: 'Head of Growth' })
  const ctx = (extra: string[] = []) => ({ skills: ['Director'], personName: 'Jordan Rivera', extraIds: extra })
  const bad = (text: string, on = ['a'], extra: string[] = []) => {
    const r = checkLine({ text, restsOn: on }, map(ach, pos, founder, skill, person), ctx(extra))
    expect(r.ok, text).toBe(false)
    if (!r.ok) expect(r.problem).toBe('term-not-in-records')
    return r
  }
  const good = (text: string, on = ['a'], extra: string[] = []) =>
    expect(checkLine({ text, restsOn: on }, map(ach, pos, founder, skill, person), ctx(extra)).ok, text).toBe(true)

  it.each([
    'I led pricing work. Director of product.',
    'Founder.',
    'Chief of staff.',
    'Head of growth.',
    'Vice president.',
    'I am a director of pricing work.',
    'Led pricing work as co-founder.',
    'Led pricing work as cofounder',
    'Led pricing work as principal',
    'Executive sponsor of pricing work',
    'Led pricing work as chief officer',
    'Directors of pricing work'
  ])('refuses %s when no record has the title', (t) => {
    bad(t)
  })
  it('names the role word', () => {
    const r = bad('Founder.')
    expect(!r.ok && r.term).toBe('founder')
  })
  it('is not satisfied by a skill or the person name', () => {
    bad('Led pricing work as a director')
  })
  it('is satisfied by the title in a record the line rests on, in any case', () => {
    good('Senior Product Manager at Northwind Labs', ['p'])
    good('senior product manager', ['p'])
    good('Founder', ['f'])
    good('Led pricing work as a manager', ['a'], ['p'])
    good('Head of Growth', ['n'])
  })
  it('does not count managed, managing, management or other words', () => {
    good('Managed the pricing roadmap.')
    good('Management of pricing launches.')
  })
  it('needs "head of" together', () => {
    good('Led pricing work to head off risk')
    bad('Head of pricing work')
    bad('Head engineer on pricing work')
  })
})

describe("a skill or the person's name supplies terms only as its whole phrase (review A, probe r1)", () => {
  const honest = [
    aRecord('position', { id: 'p', organization: 'Northwind Labs', title: 'Product Manager' }),
    aRecord('achievement', { id: 'a', positionId: 'p', text: 'Ran pricing experiments', numbers: [] }),
    aRecord('skill', { id: 'k1', name: 'Google Ads' }),
    aRecord('skill', { id: 'k2', name: 'Amazon Web Services' }),
    aRecord('skill', { id: 'k3', name: 'Microsoft Excel' }),
    aRecord('person', { id: 'n', name: 'Jordan Rivera' })
  ]
  const byId = new Map(honest.map((r) => [r.id, r]))
  const run = (t: string) => checkLine({ text: t, restsOn: ['a'] }, byId, lineContext(byId, ['p']))
  it.each([
    ['Ran pricing experiments at Google', 'Google'],
    ['Ran pricing experiments for Amazon and Microsoft', 'Amazon'],
    ['Ran pricing experiments as a Google partner', 'Google'],
    ['Ran pricing experiments with Rivera', 'Rivera']
  ])('refuses %s', (t, term) => {
    expect(run(t)).toEqual({ ok: false, problem: 'term-not-in-records', term })
  })
  it('passes the whole phrase, in any case', () => {
    expect(run('Ran pricing experiments in Google Ads').ok).toBe(true)
    expect(run('Ran pricing experiments on amazon web services with Microsoft Excel').ok).toBe(true)
    expect(run('Ran pricing experiments with Jordan Rivera').ok).toBe(true)
  })
})

describe('a skill that is rejected supplies nothing (guarding test)', () => {
  it('lineContext leaves rejected skills and a rejected person out', () => {
    const byId = new Map(
      [
        aRecord('achievement', { id: 'a', text: 'Ran pricing experiments', numbers: [] }),
        aRecord('skill', { id: 'k', name: 'Kubernetes', review: 'rejected' }),
        aRecord('skill', { id: 'k2', name: 'SQL' }),
        aRecord('person', { id: 'n', name: 'Jordan Rivera', review: 'rejected' })
      ].map((r) => [r.id, r])
    )
    expect(lineContext(byId).skills).toEqual(['SQL'])
    expect(lineContext(byId).personName).toBeUndefined()
    expect(
      inspectLine({ section: 'summary', text: 'Ran pricing experiments on Kubernetes', restsOn: ['a'] }, byId)
    ).toMatchObject({ ok: false, term: 'Kubernetes' })
    expect(inspectLine({ section: 'summary', text: 'Ran pricing experiments in SQL', restsOn: ['a'] }, byId).ok).toBe(
      true
    )
  })
})

describe('role word spellings', () => {
  const run = (title: string, line: string) => {
    const byId = new Map(
      [aRecord('position', { id: 'p', organization: 'Northwind Labs', title })].map((r) => [r.id, r])
    )
    return checkLine({ text: line, restsOn: ['p'] }, byId).ok
  }
  it('treats cofounder, co-founder and co founder as one word', () => {
    for (const t of ['Cofounder', 'Co-Founder', 'Co founder'])
      for (const l of ['Cofounder of Northwind Labs', 'Co-founder of Northwind Labs', 'Co founder of Northwind Labs']) {
        expect(run(t, l), `${t} / ${l}`).toBe(true)
      }
    expect(run('Founder', 'Co-founder of Northwind Labs')).toBe(false)
  })
  it('treats VP and vice president as the same role', () => {
    expect(run('VP of Product', 'Vice President of Product at Northwind Labs')).toBe(true)
    expect(run('Vice President, Product', 'VP of Product at Northwind Labs')).toBe(true)
    expect(run('Product Manager', 'VP of Product at Northwind Labs')).toBe(false)
    expect(run('President', 'Vice President at Northwind Labs')).toBe(false)
    expect(run('Vice President', 'President of Northwind Labs')).toBe(false)
  })
})
