import { describe, expect, it } from 'vitest'
import type { Rec } from '../model/types'
import { aRecord } from '../test/builders'
import { ach, map } from '../test/lines'
import { checkLine, numbersIn, properTerms, quoteInSource } from './checks'
import { isCommon } from './rules/properTerms'
import { hasBannedWord } from './resumeLines'

describe('checkLine proper terms and number words', () => {
  const pos = (): Rec => aRecord('position', { id: 'p1', organization: 'Acme', title: 'Lead' })
  const run = (text: string, recs: Rec[], context?: Parameters<typeof checkLine>[2]) =>
    checkLine({ text, restsOn: [recs[0].id] }, map(...recs), context)
  const a = ach('a1', 'Led the usage-based pricing migration for 4 plans')

  it('refuses a name, tool or place the records do not have', () => {
    expect(run('Led the pricing migration at Google', [a])).toEqual({
      ok: false,
      problem: 'term-not-in-records',
      term: 'Google'
    })
    expect(run('Led pricing using Kubernetes and Salesforce CPQ', [a])).toMatchObject({
      problem: 'term-not-in-records',
      term: 'Kubernetes'
    })
    expect(run('Led pricing with CPQ', [a])).toMatchObject({ term: 'CPQ' })
    expect(run('Built it in Node.js', [a])).toMatchObject({ term: 'Node.js' })
    expect(run('Shipped an iOS app', [a])).toMatchObject({ term: 'iOS' })
    expect(run('Shipped JavaScript tooling', [a])).toMatchObject({ term: 'JavaScript' })
  })
  it('lets a term through that a record has, ignoring case, as a whole word', () => {
    expect(run('Led the migration at Acme', [a, pos()]).ok).toBe(false) // Acme is in a position the line does not rest on
    expect(
      checkLine({ text: 'Led the migration at Acme', restsOn: ['a1'] }, map(a, pos()), { extraIds: ['p1'] }).ok
    ).toBe(true)
    expect(run('Led B2B pricing', [ach('a2', 'Led b2b pricing work')]).ok).toBe(true)
    expect(run('Led B2B pricing', [ach('a2', 'Led B2B2C pricing work')]).ok).toBe(false)
  })
  it("lets a skill or the person's name supply a term", () => {
    expect(run('Led B2B pricing', [a])).toMatchObject({ term: 'B2B' })
    expect(run('Led B2B pricing', [a], { skills: ['B2B'] }).ok).toBe(true)
    expect(run('Led B2B marketing', [a], { skills: ['B2B marketing'] }).ok).toBe(true)
    expect(run('Worked with Jordan on pricing', [a])).toMatchObject({ term: 'Jordan' })
    expect(run('Worked with Jordan on pricing', [a], { personName: 'Jordan Rivera' })).toMatchObject({ term: 'Jordan' })
    expect(run('Worked with Jordan Rivera on pricing', [a], { personName: 'Jordan Rivera' }).ok).toBe(true)
  })
  it('does not count the first word of the line or of a sentence, months, weekdays or I', () => {
    expect(run('Led pricing. Then moved plans. Shipped in March, then on Friday', [a]).ok).toBe(true)
    expect(run('Shipped it: Also moved plans', [a]).ok).toBe(true)
    expect(run('We led pricing', [a]).ok).toBe(true)
  })
  it('judges a capitalised word after the first sentence', () => {
    expect(run('Grew revenue. Then Expanded to Europe', [ach('a2', 'Grew revenue')])).toMatchObject({
      term: 'Expanded'
    })
    expect(run('Grew revenue. Then Expanded to Europe', [ach('a2', 'Grew revenue, then expanded to Europe')]).ok).toBe(
      true
    )
    expect(run('Grew revenue. Then expanded to Europe', [ach('a2', 'Grew revenue')])).toMatchObject({ term: 'Europe' })
  })
  it('keeps number problems ahead of term problems', () => {
    expect(run('Cut costs 90% at Google', [ach('a2', 'Cut costs 30%')])).toEqual({
      ok: false,
      problem: 'number-not-in-records'
    })
  })

  it('refuses spelled-out numbers and multipliers the records do not have', () => {
    for (const w of [
      'sixty',
      'doubled',
      'tripled',
      'twice',
      'half',
      'dozen',
      'hundred',
      'thousand',
      'million',
      'tenfold',
      'fivefold',
      'twenty',
      'one',
      'nineteen'
    ]) {
      expect(run(`Grew pricing revenue ${w} over plans`, [a]), w).toEqual({
        ok: false,
        problem: 'number-not-in-records',
        term: w
      })
    }
    expect(run('Increased revenue sixty percent and doubled conversion', [a])).toMatchObject({
      problem: 'number-not-in-records',
      term: 'sixty'
    })
  })
  it('lets a spelled-out number through when the records say the same word', () => {
    expect(run('Doubled conversion', [ach('a2', 'doubled conversion in two quarters')]).ok).toBe(true)
    expect(run('Cut ticket time in two quarters', [ach('a2', 'Cut ticket time in two quarters')]).ok).toBe(true)
    expect(run('Cut ticket time in three quarters', [ach('a2', 'Cut ticket time in two quarters')]).ok).toBe(false)
  })
  it('does not treat "one of", ordinals or other words as numbers', () => {
    expect(run('Led one of the pricing owners', [a]).ok).toBe(true)
    expect(run('Led the first and second pricing plans, a number of them', [a]).ok).toBe(true)
    expect(run('Led someone onto pricing and often', [a]).ok).toBe(true)
  })
})

describe('checkLine terms at the start of a line, sentence or after a colon', () => {
  const a = () => ach('a1', 'Led the pricing migration for two quarters')
  const run = (text: string, context?: Parameters<typeof checkLine>[2], rec: Rec = a()) =>
    checkLine({ text, restsOn: [rec.id] }, map(rec), context)

  it.each([
    ['Kubernetes migration led for the platform team.', 'Kubernetes'],
    ['Led pricing. Kubernetes was the platform.', 'Kubernetes'],
    ['Led pricing. Tools: Kubernetes', 'Kubernetes'],
    ['Tools: Kubernetes', 'Kubernetes'],
    ['Led pricing! Stripe was the client.', 'Stripe'],
    ['Led pricing… Stripe', 'Stripe']
  ])('refuses %s', (text, term) => {
    expect(run(text)).toEqual({ ok: false, problem: 'term-not-in-records', term })
    expect(run(text, { skills: ['Kubernetes', 'Stripe'] }).ok).toBe(true)
  })
  it.each([
    'Led the pricing migration.',
    'Built and ran the weekly review.',
    'Tools used daily.',
    'Responsible for pricing: Owned the roadmap.',
    'Own the pricing roadmap. Also drive plans. Then scale it.'
  ])('lets an ordinary starter through: %s', (text) => {
    expect(run(text).ok).toBe(true)
  })
  it('lets a starter that is not on the list through when a record has it, and refuses it otherwise', () => {
    expect(run('Gadgets pricing')).toMatchObject({ problem: 'term-not-in-records', term: 'Gadgets' })
    expect(run('Gadgets pricing', undefined, ach('a1', 'Led gadgets pricing for two quarters')).ok).toBe(true)
  })
  it('lets the first words of a position through when the line rests on it', () => {
    const pos: Rec = aRecord('position', { id: 'p1', organization: 'Northwind Labs', title: 'Lead' })
    const m = map(a(), pos)
    expect(checkLine({ text: 'Northwind Labs pricing lead for two quarters.', restsOn: ['a1'] }, m)).toMatchObject({
      problem: 'term-not-in-records',
      term: 'Northwind'
    })
    expect(
      checkLine({ text: 'Northwind Labs pricing lead for two quarters.', restsOn: ['a1'] }, m, { extraIds: ['p1'] }).ok
    ).toBe(true)
  })
  it('still does not count months, weekdays or I', () => {
    expect(run('March pricing. Friday review. I led it').ok).toBe(true)
  })
})

describe('checkLine ignores invisible characters', () => {
  const a = () => ach('a1', 'Led the pricing migration with 15 people')
  const run = (text: string) => checkLine({ text, restsOn: ['a1'] }, map(a()))
  it('reads a name split by a zero-width or soft-hyphen character as the name', () => {
    expect(run('Led pricing at G​oogle')).toMatchObject({ problem: 'term-not-in-records', term: 'Google' })
    expect(run('Led pricing at Goo­gle')).toMatchObject({ problem: 'term-not-in-records', term: 'Google' })
    expect(run('Led pricing at G⁠o﻿ogle')).toMatchObject({ term: 'Google' })
  })
  it('reads a number split by one as the number', () => {
    expect(numbersIn('1​5 people')).toEqual(['15'])
    expect(run('Led 1​5 people').ok).toBe(true)
    expect(run('Led 1​6 people')).toEqual({ ok: false, problem: 'number-not-in-records' })
  })
  it('reads a spelled-out number split by one as the word', () => {
    expect(run('Led dou​bled pricing')).toMatchObject({ problem: 'number-not-in-records', term: 'doubled' })
  })
  it('matches record text with invisible characters in it', () => {
    const rec = ach('a1', 'Led pricing at Goo​gle')
    expect(checkLine({ text: 'Led pricing at Google', restsOn: ['a1'] }, map(rec)).ok).toBe(true)
  })
  it('finds a quote whose source has them', () => {
    expect(quoteInSource('Led pricing at Google', 'He Led pricing at Goo⁠gle.')).toBe(true)
  })
})

describe('checkLine openers: ordinary words, and one-word names', () => {
  const base = () => ach('a1', 'Led pricing work for the team twice')
  const run = (text: string, context?: Parameters<typeof checkLine>[2], rec: Rec = base()) =>
    checkLine({ text, restsOn: [rec.id] }, map(rec), context)

  it.each([
    ['Boeing supplier program.', 'Boeing'],
    ['Boeing and Airbus partnership.', 'Boeing'],
    ['Reed College program led.', 'Reed'],
    ['Sterling Bank migration.', 'Sterling'],
    ['Led pricing. Boeing and Airbus', 'Boeing'],
    ['Kubernetes migration led for the platform team.', 'Kubernetes'],
    ['Led pricing. Stripe was the client.', 'Stripe'],
    ['Tools: Kubernetes', 'Kubernetes']
  ])('refuses %s naming %s, and passes when a skill holds the word', (text, term) => {
    expect(run(text)).toEqual({ ok: false, problem: 'term-not-in-records', term })
    const all = text.match(/\p{Lu}\p{L}+/gu) ?? []
    expect(run(text, { skills: all }).ok).toBe(true)
  })
  it('passes a word a record holds', () => {
    expect(run('Boeing supplier program.', undefined, ach('a1', 'Led Boeing pricing for the team twice')).ok).toBe(true)
  })
  it('names the second company when only the first is known', () => {
    expect(run('Boeing and Airbus partnership.', { skills: ['Boeing'] })).toMatchObject({ term: 'Airbus' })
  })

  const OPENERS = [
    'Oversaw',
    'Rebuilt',
    'Rose',
    'Became',
    'Was',
    'Left',
    'Twice',
    'Per',
    'Via',
    'Into',
    'Upon',
    'Under',
    'Beyond',
    'Several',
    'Multiple',
    'Various',
    'Top',
    'New',
    'Strong',
    'Deep',
    'Sole',
    'Single',
    'Full',
    'Early',
    'Highly',
    'Proven',
    'Accountable',
    'Strategic',
    'Staff',
    'Owner',
    'Consultant',
    'Specialist',
    'Associate',
    'Engineer',
    'Analyst',
    'Intern',
    'Expert',
    'Focus',
    'Responsibility',
    'Responsibilities',
    'Duties',
    'Tasks',
    'Ownership',
    'Leadership',
    'Management',
    'Oversight',
    'Delivery',
    'Development',
    'Creation',
    'Rollout',
    'Migration',
    'Implementation',
    'Co-led',
    'Co-founded',
    'Cross-functional',
    'Cross-sold',
    'Full-stack',
    'Early-stage',
    'Hands-on',
    'Data-driven',
    'Self-served',
    'Pre-sales',
    'Post-sales',
    'Co-Led',
    'Cross-Functional',
    'Managed',
    'Shipped',
    'Launching',
    'Teams',
    'Running',
    'Graduated',
    'Applied',
    'Launches'
  ]
  it.each(OPENERS)('lets %s open a clean line', (w) => {
    expect(run(`${w} pricing work for the team`).ok, w).toBe(true)
    expect(run(`Led pricing. ${w} the plan`).ok, w).toBe(true)
    expect(run(`Tools: ${w} the plan`).ok, w).toBe(true)
  })
  it('judges a hyphenated opener part by part and names the unsupported part', () => {
    expect(run('Boeing-led pricing')).toMatchObject({ term: 'Boeing' })
    expect(run('Boeing-led pricing', { skills: ['Boeing'] }).ok).toBe(true)
    expect(run('Co-Zeta pricing')).toMatchObject({ term: 'Zeta' })
  })
  it('still checks capitalised words elsewhere in a sentence', () => {
    expect(run('Led pricing with Managed Services')).toMatchObject({ term: 'Managed' })
  })
})

describe('banned words', () => {
  it('no longer bans "dynamic" (an honest pricing line)', () => {
    expect(hasBannedWord('Launched dynamic pricing for 3 markets')).toBe(false)
    expect(hasBannedWord('A passionate leader')).toBe(true)
  })
})

describe('common openers and names that look like ordinary words', () => {
  it('never treats Lowes as an ordinary word', () => {
    expect(isCommon('lowes')).toBe(false)
    expect(properTerms('Lowes pricing rollout')).toEqual(['Lowes'])
  })
  it.each([
    'spearhead',
    'operationalize',
    'institute',
    'revamp',
    'spin',
    'spun',
    'bootstrap',
    'upskill',
    'triage',
    'instrument',
    'provision',
    'containerize',
    'prospect',
    'upsell',
    'reactivate',
    'rebrand',
    'localize',
    'moderate',
    'wireframe',
    'liaise',
    'interface',
    'sequence',
    'digitize',
    'harmonize',
    'synchronize',
    'register',
    'outperform',
    'plot',
    'accessibility',
    'governance',
    'savings',
    'churn',
    'bookings',
    'throughput',
    'latency',
    'uptime',
    'privacy'
  ])('treats %s as an ordinary opener', (w) => {
    expect(isCommon(w)).toBe(true)
    const cap = w[0].toUpperCase() + w.slice(1)
    expect(properTerms(`${cap} the pricing work`)).toEqual([])
  })
  it('still leaves brand-like words off the list', () => {
    for (const w of ['target', 'sketch', 'beat', 'book', 'land']) expect(isCommon(w), w).toBe(false)
  })
})
