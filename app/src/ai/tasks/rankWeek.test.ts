import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../task'
import { keepWhy, rankWeek } from './rankWeek'

// This week's order (#526): Claude orders code's steps and may say why; code keeps only known steps and clean whys.

const steps = [
  { key: 'thank:c1', kind: 'thank' as const, basis: 'intro' as const, daysAgo: 9, warmth: 'know-well' },
  { key: 'referral:c2:t1', kind: 'referral' as const, relationship: 'former-colleague', warmth: 'close', jobId: 't1' },
  { key: 'reconnect:c3', kind: 'reconnect' as const, lastContactDaysAgo: 95 }
]

describe('rankWeek', () => {
  it('gives Claude the steps by key, with relationship, warmth and days, as data', () => {
    const p = rankWeek.prompt({ steps })
    expect(p).toContain('[thank:c1] say thank you; they made an introduction, no thank-you logged; 9 days ago')
    expect(p).toContain('[referral:c2:t1] ask for an introduction or a referral for a saved job')
    expect(p).toContain('relationship: former-colleague; warmth: close; saved job t1')
    expect(p).toContain('[reconnect:c3] reconnect; last contact 95 days ago')
  })

  it('keeps Claude’s order of the known steps, once each, and puts any left out after them in code’s order', () => {
    const out = checkAnswer(
      rankWeek,
      {
        steps: [
          { key: 'referral:c2:t1', why: 'You know them well, and this job is one you saved.' },
          { key: 'made-up', why: 'Invented.' },
          { key: 'referral:c2:t1' }
        ]
      },
      { steps }
    )
    expect(out).toEqual({
      steps: [
        { key: 'referral:c2:t1', why: 'You know them well, and this job is one you saved.' },
        { key: 'thank:c1' },
        { key: 'reconnect:c3' }
      ]
    })
  })

  it('keeps a why only when it is one short sentence with no name, figure or date', () => {
    expect(keepWhy('A thank-you keeps the door open')).toBe('A thank-you keeps the door open.')
    expect(keepWhy('I think a short note helps.')).toBe('I think a short note helps.')
    expect(keepWhy('Priya at Stripe would help.')).toBeUndefined()
    expect(keepWhy('You know Priya well.')).toBeUndefined()
    expect(keepWhy('It has been 95 days.')).toBeUndefined()
    expect(keepWhy('Do it now. Then rest.')).toBeUndefined()
    expect(keepWhy('This contact is verified as warm.')).toBeUndefined()
    expect(keepWhy(Array(21).fill('word').join(' '))).toBeUndefined()
  })
})
