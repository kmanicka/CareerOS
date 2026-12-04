import { describe, expect, it } from 'vitest'
import { aRecord } from '../test/builders'
import { suggestRoles } from './roles'

const role = (id: string, title: string, start: string, end?: string, more: Record<string, unknown> = {}) =>
  aRecord('position', { id, organization: 'Acme', title, start, ...(end ? { end } : {}), ...more })
const ach = (id: string, text: string, review: 'confirmed' | 'rejected' = 'confirmed') =>
  aRecord('achievement', { id, text, numbers: [], review })
const suggest = suggestRoles

describe('suggestRoles (#299)', () => {
  it('gives the person’s own titles, newest first, with plain-words titles, without repeats', () => {
    const recs = [
      role('p1', 'Product manager', '2016', '2019'),
      role('p2', 'Senior product manager', '2019', 'present', { plainTitle: 'Head of product for payments' }),
      role('p3', 'Product  Manager', '2012', '2016'),
      role('p4', 'Analyst', '2010', '2012')
    ]
    expect(suggest(recs)).toEqual([
      { title: 'Senior product manager', factIds: ['p2'] },
      { title: 'Head of product for payments', factIds: ['p2'] },
      { title: 'Product manager', factIds: ['p1', 'p3'] },
      { title: 'Analyst', factIds: ['p4'] }
    ])
  })

  it('never counts a rejected fact', () => {
    // A rejected role is left out.
    const recs = [
      ach('a1', 'Designed the payments API', 'rejected'),
      role('p1', 'Staff engineer', '2015', 'present', { review: 'rejected' }),
      role('p2', 'Software engineer', '2012', '2015')
    ]
    expect(suggest(recs)).toEqual([{ title: 'Software engineer', factIds: ['p2'] }])
    expect(suggest([role('p1', 'Staff engineer', '2015', undefined, { review: 'rejected' })])).toEqual([])
  })

  it('gives nothing with no roles', () => {
    expect(suggest([ach('a1', 'Cut p99 latency by 40%')])).toEqual([])
  })
})
