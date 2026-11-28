import { describe, expect, it } from 'vitest'
import { aRecord, byId } from '../test/builders'
import { checkBridge, checkPlainTitle } from './bridge'

// "Your words" (decision 2 of the 2026-11-27 review, issue #54).

describe('describing a fact in your own words', () => {
  const pos = aRecord('position', { id: 'p', organization: 'Lincoln High School', title: 'English Teacher' })
  const fact = aRecord('achievement', {
    id: 'a',
    positionId: 'p',
    text: 'Planned lessons for 120 students a term and ran parent workshops',
    numbers: ['120']
  })
  const all = byId(pos, fact)
  it("allows ordinary words and the new field's vocabulary", () => {
    expect(
      checkBridge('Designed training for 120 learners a term and ran workshops for adults', fact, all)
    ).toBeUndefined()
  })
  it('refuses a figure the fact does not have', () => {
    expect(checkBridge('Designed training for 200 learners a term', fact, all)?.problem).toBe('number-not-in-records')
  })
  it('refuses a rank the fact does not have', () => {
    expect(checkBridge('Led a training team for 120 learners', fact, all)).toMatchObject({ term: 'lead' })
  })
  it('refuses a name the fact does not have', () => {
    expect(checkBridge('Designed Articulate courses for 120 learners', fact, all)).toMatchObject({
      problem: 'term-not-in-records',
      term: 'Articulate'
    })
  })
  it("may use the words of the fact's position", () => {
    expect(checkBridge('As an English teacher, designed training for 120 learners', fact, all)).toBeUndefined()
  })
})

describe('a title in plain words', () => {
  const pos = aRecord('position', { id: 'p', organization: 'US Army', title: 'First Sergeant' })
  const a = aRecord('achievement', {
    id: 'a',
    positionId: 'p',
    text: 'Led 140 soldiers in logistics and supply',
    numbers: ['140']
  })
  const all = byId(pos, a)
  it("may name what the position's achievements say", () => {
    expect(checkPlainTitle('Operations and logistics lead for 140 staff', pos, all)).toBeUndefined()
  })
  it('refuses a rank none of them has', () => {
    expect(checkPlainTitle('Director of logistics', pos, all)).toMatchObject({ term: 'director' })
  })
})
