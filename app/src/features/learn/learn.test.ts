import { describe, expect, it } from 'vitest'
import { LEARN_LIMITS } from '../../runtime/limits'
import { aLogEntry, aPath, aRecord } from '../../test/builders'
import { forJobs, logSince, monthDay, otherWeeks, progressWords, toward } from './copy'
import {
  cleanHours,
  cleanLink,
  cleanLog,
  cleanLogHours,
  factState,
  logFormOf,
  logOrder,
  logTotal,
  nextResourceId
} from './learn'

describe('a link the person adds to a path', () => {
  it('keeps an https:// address and a title, from you; never a rating', () => {
    const r = cleanLink({ link: ' https://example.com/notes ', title: ' My notes ' }, aPath(), 'r1', '2026-12-03')
    expect(r).toEqual({
      ok: true,
      resource: { id: 'r1', link: 'https://example.com/notes', title: 'My notes', from: 'you', added: '2026-12-03' }
    })
  })

  it('refuses an address that is not a full https:// one, and a path that holds as many as it can', () => {
    for (const link of ['', 'example.com', 'http://example.com', 'https://', 'https://exa mple.com', 'javascript:x'])
      expect(cleanLink({ link, title: '' }, aPath(), 'r1', '2026-12-03')).toEqual({ ok: false, problem: 'link' })
    const resources = Array.from({ length: LEARN_LIMITS.resources }, (_, i) => ({
      id: `r${i + 1}`,
      link: 'https://example.com',
      from: 'you' as const,
      added: '2026-12-01'
    }))
    expect(cleanLink({ link: 'https://a.dev', title: '' }, aPath({ resources }), 'x', '2026-12-03')).toEqual({
      ok: false,
      problem: 'full'
    })
  })

  it('takes the next free id', () => {
    const r = (id: string) => ({ id, link: 'https://a.dev', from: 'you' as const, added: '2026-12-01' })
    expect(nextResourceId(aPath())).toBe('r1')
    expect(nextResourceId(aPath({ resources: [r('r2')] }))).toBe('r3')
  })
})

describe('hours a week as typed', () => {
  it('is a whole number from 1 to 60', () => {
    expect(cleanHours(' 6 ')).toBe(6)
    expect(cleanHours('60')).toBe(60)
    for (const t of ['', '0', '61', '2.5', 'six', '-3']) expect(cleanHours(t)).toBeNull()
  })
})

describe('Learn’s words', () => {
  it('names two jobs, then how many more', () => {
    expect(forJobs(['Stripe'])).toBe('For Stripe')
    expect(forJobs(['Stripe', 'Datadog', 'Stripe'])).toBe('For Stripe and Datadog')
    expect(forJobs(['Stripe', 'Datadog', 'Snowflake', 'Plaid', 'Cloudflare'])).toBe('For Stripe, Datadog and 3 more')
  })

  it('says progress, days and the folded weeks in words', () => {
    expect(progressWords(12, 30, 4, 9)).toBe('12 of 30 hours · 4 of 9 steps done')
    expect(progressWords(2.5, 30, 1, 9, false)).toBe('2.5 of 30 hours · 1 of 9 steps')
    expect(monthDay('2026-12-24')).toBe('Dec 24')
    expect(otherWeeks([{ week: 1, done: true }])).toBe('Week 1 (done)')
    expect(
      otherWeeks([
        { week: 1, done: true },
        { week: 4, done: false }
      ])
    ).toBe('Week 1 (done) and week 4')
    expect(toward('Lead design', 5, 7)).toBe('Toward “Lead design”, asked for by 5 of your 7 saved jobs.')
    expect(toward('Lead design', 0, 7)).toBe('Toward “Lead design”.')
  })
})

describe('the learning log (#531)', () => {
  const TODAY = '2026-12-03'
  const form = (over: Partial<ReturnType<typeof logFormOf>> = {}) => ({
    ...logFormOf(TODAY),
    hours: '2.5',
    what: '  Designed a rate limiter\n and wrote it up. ',
    ...over
  })

  it('takes hours in halves, more than none and at most a day', () => {
    expect(['1', '2.5', '2,5', '0.5', '24', '3.0'].map(cleanLogHours)).toEqual([1, 2.5, 2.5, 0.5, 24, 3])
    for (const t of ['', '0', '0.0', '25', '2.25', '1.7', 'two', '-1']) expect(cleanLogHours(t)).toBeNull()
  })

  it('keeps the day, the hours, what (one line), an https link and the path', () => {
    expect(cleanLog(form({ link: ' https://github.com/me/notes ', pathId: 'path_1' }), TODAY)).toEqual({
      ok: true,
      entry: {
        date: TODAY,
        hours: 2.5,
        what: 'Designed a rate limiter and wrote it up.',
        link: 'https://github.com/me/notes',
        pathId: 'path_1'
      }
    })
    expect(cleanLog(form(), TODAY)).toEqual({
      ok: true,
      entry: { date: TODAY, hours: 2.5, what: 'Designed a rate limiter and wrote it up.' }
    })
  })

  it('says what is wrong, field by field', () => {
    expect(cleanLog(form({ date: '2026-12-04' }), TODAY)).toEqual({ ok: false, problem: 'date' })
    expect(cleanLog(form({ date: '' }), TODAY)).toEqual({ ok: false, problem: 'date' })
    expect(cleanLog(form({ hours: '' }), TODAY)).toEqual({ ok: false, problem: 'hours' })
    expect(cleanLog(form({ what: '  ' }), TODAY)).toEqual({ ok: false, problem: 'what' })
    expect(cleanLog(form({ what: 'x'.repeat(LEARN_LIMITS.what + 1) }), TODAY)).toEqual({ ok: false, problem: 'what' })
    for (const link of ['github.com/me', 'http://github.com/me', 'javascript:alert(1)'])
      expect(cleanLog(form({ link }), TODAY)).toEqual({ ok: false, problem: 'link' })
  })

  it('lists the log newest first, and counts its hours since the first day', () => {
    const a = aLogEntry({ id: 'a', date: '2026-11-20', hours: 4 })
    const b = aLogEntry({ id: 'b', date: '2026-12-02', hours: 2.5, addedAt: '2026-12-02T09:00:00.000Z' })
    const c = aLogEntry({ id: 'c', date: '2026-12-02', hours: 1.5, addedAt: '2026-12-02T18:00:00.000Z' })
    expect(logOrder([a, b, c]).map((e) => e.id)).toEqual(['c', 'b', 'a'])
    expect(logTotal([a, b, c])).toEqual({ hours: 8, since: '2026-11-20' })
    expect(logSince(8, '2026-11-20')).toBe('What you learned or built: 8 hours since Nov 20.')
    expect(logSince(1, '2026-11-20')).toBe('What you learned or built: 1 hour since Nov 20.')
  })

  it('shows an offered fact as waiting until the person confirms it; rejected or gone, the line is the log only', () => {
    const rec = (review: 'unreviewed' | 'confirmed' | 'rejected') =>
      aRecord('achievement', { id: 'rec_1', text: 'Built it.', review })
    const e = aLogEntry({ factId: 'rec_1' })
    expect(factState(e, new Map([['rec_1', rec('unreviewed')]]))?.state).toBe('waiting')
    expect(factState(e, new Map([['rec_1', rec('confirmed')]]))?.state).toBe('confirmed')
    expect(factState(e, new Map([['rec_1', rec('rejected')]]))).toBeNull()
    expect(factState(e, new Map())).toBeNull()
    expect(factState(aLogEntry(), new Map([['rec_1', rec('unreviewed')]]))).toBeNull()
  })
})
