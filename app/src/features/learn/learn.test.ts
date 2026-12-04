import { describe, expect, it } from 'vitest'
import { LEARN_LIMITS } from '../../runtime/limits'
import { aPath } from '../../test/builders'
import { forJobs, monthDay, otherWeeks, progressWords, toward } from './copy'
import { cleanHours, cleanLink, nextResourceId } from './learn'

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
