// The chat claim check (#328): each PRD v2.1 section 9.2 rule, passing and failing.
import { describe, expect, it } from 'vitest'
import type { Rec } from '../model/types'
import { aRecord } from '../test/builders'
import { checkChatPrompt, checkChatSentence, type ChatCheckContext } from './claims'

const pos = aRecord('position', { id: 'pos', organization: 'Northwind Labs', title: 'Product Manager', start: '2021' })
const mig = aRecord('achievement', { id: 'mig', text: 'Helped with the migration to Kafka', numbers: [] })
const sql = aRecord('skill', { id: 'sql', name: 'SQL' })
const person = aRecord('person', { id: 'me', name: 'Jordan Rivera' })
const rej = aRecord('skill', { id: 'rej', name: 'Rust', review: 'rejected' })
const yandex = aRecord('position', {
  id: 'ya',
  organization: 'Яндекс',
  title: 'Analyst',
  aliases: ['Yandex']
} as never)
const BASE: Rec[] = [pos, mig, sql, person, rej, yandex]
const ctx = (over: Partial<ChatCheckContext> = {}, records: Rec[] = BASE): ChatCheckContext => ({
  records,
  sent: new Set(records.map((r) => r.id)),
  ...over
})
const check = (s: string, over: Partial<ChatCheckContext> = {}, records?: Rec[]) =>
  checkChatSentence(s, ctx(over, records))
const rule = (s: string, over: Partial<ChatCheckContext> = {}, records?: Rec[]) => {
  const r = check(s, over, records)
  return r.ok ? 'ok' : r.rule
}

describe('1. markers are real', () => {
  it('passes a marker sent this turn, and returns the text without it', () => {
    expect(check('You worked at Northwind Labs [f:pos].')).toEqual({
      ok: true,
      text: 'You worked at Northwind Labs.',
      facts: ['pos']
    })
  })
  it('fails a malformed, unknown, unsent or rejected marker', () => {
    expect(rule('You know SQL [f:].')).toBe('marker')
    expect(rule('You know SQL [f:nope].')).toBe('unsent-record')
    expect(rule('You know SQL [f:sql].', { sent: new Set(['pos']) })).toBe('unsent-record')
    expect(rule('You know Rust [f:rej].')).toBe('rejected-record')
  })
})

describe('2. a sentence about the person runs the line rules', () => {
  it('is about the person when it is second person, names them, or names something in their records', () => {
    expect(rule('You led a team of 40 [f:pos].')).toBe('number-not-in-records')
    expect(rule('Jordan Rivera led 40 people.')).toBe('number-not-in-records')
    expect(rule('Northwind Labs grew to 400 staff under the pricing team.')).toBe('number-not-in-records')
    expect(rule('Start with the posting’s first line.')).toBe('ok')
  })
  it('an uncited sentence about the person is checked against the whole profile', () => {
    expect(rule('You know SQL.')).toBe('ok')
    expect(rule('You know Golang.')).toBe('term-not-in-records')
  })
  it('passes field words the records hold: NCOIC, MOS 92Y, Sergeant First Class, unit plans, charge nurse', () => {
    const recs = [
      aRecord('position', { id: 'p1', organization: 'US Army', title: 'Sergeant First Class' }),
      aRecord('achievement', { id: 'a1', text: 'NCOIC of the battalion S4, MOS 92Y', numbers: [] }),
      aRecord('achievement', { id: 'a2', text: 'Designed unit plans for 140 students', numbers: ['140'] }),
      aRecord('position', { id: 'p2', organization: 'St Mary’s', title: 'Charge nurse' }),
      aRecord('achievement', { id: 'a3', text: 'Epic super-user for the ward', numbers: [] })
    ]
    expect(rule('You were NCOIC with MOS 92Y [f:a1].', {}, recs)).toBe('ok')
    expect(rule('You served as a Sergeant First Class [f:p1].', {}, recs)).toBe('ok')
    expect(rule('You designed unit plans for 140 students [f:a2].', {}, recs)).toBe('ok')
    expect(rule('You were a charge nurse, Epic super-user [f:p2] [f:a3].', {}, recs)).toBe('ok')
  })
})

describe('3. never "confirmed", "verified" or "checked" about the person', () => {
  it('fails it about the person, passes it elsewhere', () => {
    expect(rule('Your SQL is confirmed [f:sql].')).toBe('claims-confirmed')
    expect(rule('I checked the posting’s first line.')).toBe('ok')
  })
})

describe('4. negation', () => {
  it('fails "never used X" when a record shows X', () => {
    expect(rule('You’ve never used SQL.')).toBe('negation')
    expect(rule('You haven’t worked at Northwind Labs.')).toBe('negation')
  })
  it('passes a "not" that names nothing the records show', () => {
    expect(rule('You don’t need to answer that now.')).toBe('ok')
  })
})

describe('5. posting text is never evidence, and the job’s title is never the person’s', () => {
  const job = { company: 'Acme', role: 'Director of Product', posting: 'Stripe and Adyen experience' }
  it('fails the target title at the target company', () => {
    expect(rule('You were Director of Product at Acme.', { job })).toBe('claims-target-job')
  })
  it('fails a posting term given to the person, and passes the job’s words in a sentence about the job alone', () => {
    expect(rule('You know Stripe well.', { job })).toBe('term-not-in-records')
    expect(rule('Acme asks for Stripe and Adyen experience.', { job })).toBe('ok')
  })
  it('the job’s company may be named beside the person', () => {
    expect(rule('Your SQL fits what Acme asks [f:sql].', { job })).toBe('ok')
  })
})

describe('6. names', () => {
  it('matches Cyrillic and Latin spellings of one company through a saved alias', () => {
    expect(rule('You were an Analyst at Яндекс [f:ya].')).toBe('ok')
    expect(rule('You were an Analyst at Yandex [f:ya].')).toBe('ok')
  })
  it('fails a lower-case name with no record', () => {
    expect(rule('You were at google for years.')).toBe('name')
    expect(rule('You were at northwind labs [f:pos].')).toBe('ok')
  })
})

describe('7. bridge terms are words, never evidence', () => {
  it('allows a saved bridge term, but not a figure from it', () => {
    const recs = [aRecord('position', { id: 'p', organization: 'US Army', title: 'Platoon Sergeant' })]
    expect(rule('You were an Operations Supervisor [f:p].', { bridgeTerms: ['Operations Supervisor'] }, recs)).toBe(
      'ok'
    )
    expect(rule('You were an Operations Supervisor [f:p].', {}, recs)).toBe('term-not-in-records')
    expect(rule('You led 40 staff [f:p].', { bridgeTerms: ['40 staff'] }, recs)).not.toBe('ok')
  })
})

describe('8. counts and lists about the person', () => {
  it('fails "4 of your 6 jobs" and "your three roles"', () => {
    expect(rule('4 of your 6 jobs ask for SQL.')).toBe('count')
    expect(rule('Your three roles all used SQL.')).toBe('count')
  })
})

describe('9. filler in drafts and pitches', () => {
  it('fails filler in a draft, not in an ordinary reply', () => {
    expect(rule('You are a results-driven team player [f:pos].', { mode: 'draft' })).toBe('filler')
    expect(rule('You are a results-driven team player [f:pos].', { mode: 'ordinary' })).not.toBe('filler')
  })
})

describe('10. comfort in a distress reply', () => {
  it('passes empathy that claims nothing, and still checks a claim', () => {
    expect(rule('That sounds hard, and you are not alone in it.', { mode: 'distress' })).toBe('ok')
    expect(rule('You led 40 people through it.', { mode: 'distress' })).toBe('number-not-in-records')
  })
})

describe('11. links', () => {
  it('keeps a link only if the person typed or pasted its exact URL', () => {
    expect(rule('See https://acme.example/jobs/1 for the pay.', { personText: ['https://acme.example/jobs/1'] })).toBe(
      'ok'
    )
    expect(rule('See https://evil.example/x for the pay.', { personText: ['https://acme.example/jobs/1'] })).toBe(
      'link'
    )
  })
})

describe('natural coach phrasing (#518)', () => {
  it('"First," and "first step" order advice; "the first PM" is still a figure', () => {
    expect(rule('First, look at your saved jobs.')).toBe('ok')
    expect(rule('Your first step is to pick a direction.')).toBe('ok')
    expect(rule('You were the first PM at Northwind Labs.')).toBe('number-not-in-records')
  })
  it('a search word after "for" is not a lower-case name; "at globex" is', () => {
    expect(rule('I can’t look for jobs for you until I know your direction.')).toBe('ok')
    expect(rule('You were at globex.')).toBe('name')
  })
  it('"OK" is not a term', () => {
    expect(rule('Your Snowflake fact still needs your OK.')).toBe('term-not-in-records')
    expect(rule('It still needs your OK.')).toBe('ok')
  })
})

describe('a Claude chat prompt (#518)', () => {
  const prompt = (s: string, over: Partial<ChatCheckContext> = {}) => {
    const r = checkChatPrompt(s, ctx(over))
    return r.ok ? 'ok' : r.rule
  }
  it('passes a search request that names what to look for', () => {
    expect(prompt('Use CareerOS to find senior PM roles at Stripe, posted this week, in Seattle or remote')).toBe('ok')
    expect(prompt('Use CareerOS to help me find roles that match my background')).toBe('ok')
    expect(prompt('Use CareerOS to find roles that fit my work at Northwind Labs')).toBe('ok')
  })
  it('fails a claim about the person in the first person, and what fails in any sentence', () => {
    expect(prompt('Use CareerOS to find roles; I led 40 engineers at Google')).toBe('number-not-in-records')
    expect(prompt('Use CareerOS to find roles; I was a director at Globex')).toBe('term-not-in-records')
    expect(prompt('Use CareerOS to find roles paying $250k')).toBe('pay')
    expect(prompt('Use CareerOS to find roles paying $250k', { personText: ['at least $250k'] })).toBe('ok')
  })
})
