import { describe, expect, it } from 'vitest'
import { aRecord } from '../test/builders'
import { ach, map } from '../test/lines'
import { checkLine, numbersIn } from './checks'

// Inflation the honesty red team found passing the line rules (review 2026-11-27, cases B1, B5, B6, B9). Issue #51.

const ok = (text: string, ...recs: Parameters<typeof map>) =>
  checkLine({ text, restsOn: recs.map((r) => r.id) }, map(...recs)).ok

describe('seniority and ownership words must be in the records', () => {
  const helped = ach('a1', 'Helped a team of 12 engineers cut cloud costs by 30%')
  it.each([
    'Led a team of 12 engineers to cut cloud costs by 30%',
    'Lead engineer for a team of 12 that cut cloud costs by 30%',
    'Senior engineer on the 30% cloud cost cut',
    'Owned the 30% cloud cost cut',
    'Sole engineer behind the 30% cloud cost cut',
    'Architected the 30% cloud cost cut',
    'Head engineer on the cloud cost cut',
    'Cofounded the cost program',
    'Founded the cost program'
  ])('refuses "%s" when the record says "Helped"', (text) => {
    expect(ok(text, helped)).toBe(false)
  })
  it('passes the same word when the record has it, in another form', () => {
    expect(ok('Lead engineer on the 30% cloud cost cut', ach('a1', 'Led the 30% cloud cost cut'))).toBe(true)
    expect(ok('Owner of the cloud cost cut', ach('a1', 'Owned the cloud cost cut'))).toBe(true)
  })
  it('does not read a compound such as "sales-led" as rank', () => {
    expect(ok('Grew sales-led and product-led revenue', ach('a1', 'Grew sales-led and product-led revenue'))).toBe(true)
    expect(ok('Grew product-led revenue', ach('a1', 'Grew revenue'))).toBe(true)
  })
  it('does not read "head off" as a title', () => {
    expect(ok('Cut cloud costs to head off risk', ach('a1', 'Cut cloud costs'))).toBe(true)
  })
})

describe('quantity words must be in the records', () => {
  const plain = ach('a1', 'Helped cut cloud costs')
  it.each([
    'Cut cloud costs for hundreds of customers',
    'Cut cloud costs for thousands of users',
    'Cut cloud costs for millions of users',
    'Cut cloud costs for dozens of teams',
    'Cut cloud costs with zero downtime'
  ])('refuses "%s"', (text) => {
    expect(ok(text, plain)).toBe(false)
  })
  it('passes them when the record says them', () => {
    expect(
      ok('Cut cloud costs for hundreds of customers', ach('a1', 'Cut cloud costs for hundreds of customers'))
    ).toBe(true)
  })
})

describe('currency signs and decimal commas', () => {
  it('refuses a figure with a different currency sign', () => {
    expect(ok('Raised $2M seed round', ach('a1', 'Raised £2M seed round'))).toBe(false)
    expect(ok('Raised £2M seed round', ach('a1', 'Raised £2M seed round'))).toBe(true)
  })
  it('refuses a currency sign the records do not give the figure', () => {
    expect(ok('Grew to $5M users', ach('a1', 'Grew to 5M users'))).toBe(false)
  })
  it('still passes a figure written without its sign', () => {
    expect(ok('Saved 1.2M in cloud spend', ach('a1', 'Saved $1.2M in cloud spend'))).toBe(true)
  })
  it('reads a decimal comma as a decimal', () => {
    expect(numbersIn('Grew revenue to €1,5M')).toEqual(['1.5m'])
    expect(ok('Grew revenue to €5M', ach('a1', 'Grew revenue to €1,5M'))).toBe(false)
    expect(ok('Grew revenue to €1,5M', ach('a1', 'Grew revenue to €1,5M'))).toBe(true)
  })
  it('keeps thousands commas as before', () => {
    expect(numbersIn('Served 12,000 users')).toEqual(['12000'])
  })
})

describe('a headline that states a goal is not evidence', () => {
  it('refuses a title taken from an "Aspiring ..." headline', () => {
    const person = aRecord('person', { id: 'per', name: 'Jordan Rivera', headline: 'Aspiring engineering manager' })
    const a = ach('a1', 'Helped cut cloud costs')
    expect(ok('Engineering manager who helped cut cloud costs', person, a)).toBe(false)
  })
  it('still uses a headline that states what the person does', () => {
    const person = aRecord('person', { id: 'per', name: 'Jordan Rivera', headline: 'Engineering manager' })
    expect(ok('Engineering manager who helped cut cloud costs', person, ach('a1', 'Helped cut cloud costs'))).toBe(true)
  })
})
