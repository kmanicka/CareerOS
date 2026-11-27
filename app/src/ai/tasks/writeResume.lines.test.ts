import { describe, expect, it } from 'vitest'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import type { Rec } from '../../model/types'
import { input, only, texts, type Line } from '../../test/writeResume'
import { type ResumeInput } from './writeResume'

describe('writeResume check', () => {
  describe('experience lines', () => {
    const exp = (l: Partial<Line>) =>
      only([{ section: 'experience', positionId: 'rec_pos_senior', restsOn: ['rec_ach_pricing'], ...l }])
    it('drops one with no positionId', () => {
      expect(exp({ positionId: undefined }).dropped).toBe(1)
    })
    it('drops one attached to the wrong position', () => {
      // The achievement belongs to the senior role; the line says growth.
      const out = exp({ positionId: 'rec_pos_growth' })
      expect(out.lines).toEqual([])
      expect(out.dropped).toBe(1)
    })
    it('drops one whose positionId is not a position record', () => {
      expect(exp({ positionId: 'rec_skill_sql', restsOn: ['rec_skill_sql'] }).dropped).toBe(1)
      expect(exp({ positionId: 'rec_nowhere' }).dropped).toBe(1)
    })
    it("drops one that also rests on another position's achievement", () => {
      expect(exp({ restsOn: ['rec_ach_pricing', 'rec_ach_dash'] }).dropped).toBe(1)
    })
    it('drops one resting on an achievement with no position', () => {
      const loose: Rec = {
        id: 'rec_ach_loose',
        kind: 'achievement',
        text: 'Coached two new managers',
        numbers: [],
        prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
        updatedAt: 'x'
      }
      const i = input({ records: [...RESUME_RECORDS, loose] })
      expect(
        only(
          [
            {
              section: 'experience',
              positionId: 'rec_pos_senior',
              restsOn: ['rec_ach_loose'],
              text: 'Coached new managers.'
            }
          ],
          i
        ).dropped
      ).toBe(1)
    })
    it('drops one on a rejected position', () => {
      const records = RESUME_RECORDS.map((r) =>
        r.id === 'rec_pos_senior' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r
      )
      expect(
        only(
          [
            { section: 'experience', positionId: 'rec_pos_senior', restsOn: ['rec_pos_senior'], text: 'Owned pricing.' }
          ],
          input({ records })
        ).dropped
      ).toBe(1)
    })
    it('keeps one that rests on its own achievement', () => {
      expect(exp({}).lines).toHaveLength(1)
    })
    it('drops one that rests on the position record alone', () => {
      const out = only([
        {
          section: 'experience',
          positionId: 'rec_pos_senior',
          restsOn: ['rec_pos_senior'],
          text: 'Owned pricing and packaging.'
        }
      ])
      expect(out.lines).toEqual([])
      expect(out.dropped).toBe(1)
    })
    it("keeps one that rests on its position and its achievement, and names the position's company", () => {
      const out = only([
        {
          section: 'experience',
          positionId: 'rec_pos_senior',
          restsOn: ['rec_pos_senior', 'rec_ach_pricing'],
          text: 'Led pricing work at Northwind Labs.'
        }
      ])
      expect(out.lines).toHaveLength(1)
    })
    it('clears positionId on lines of other sections', () => {
      const out = only([{ section: 'summary', positionId: 'rec_pos_senior' }])
      expect(out.lines[0].positionId).toBeUndefined()
    })
  })

  describe('skills lines', () => {
    it('keeps a skill that equals the record name ignoring case, written as the record spells it', () => {
      const out = only([{ section: 'skills', text: 'sql', restsOn: ['rec_skill_sql'] }])
      expect(texts(out)).toEqual(['SQL'])
    })
    it('drops a skill that is not the name of a record it rests on', () => {
      const out = only([
        { section: 'skills', text: 'Kubernetes', restsOn: ['rec_skill_sql'] },
        { section: 'skills', text: 'SQL and Python', restsOn: ['rec_skill_sql'] },
        { section: 'skills', text: 'SQL', restsOn: ['rec_pos_senior'] }
      ])
      expect(out.lines).toEqual([])
      expect(out.dropped).toBe(3)
    })
    it('keeps a skill once', () => {
      const out = only([
        { section: 'skills', text: 'SQL', restsOn: ['rec_skill_sql'] },
        { section: 'skills', text: 'sql', restsOn: ['rec_skill_sql'] }
      ])
      expect(out.lines).toHaveLength(1)
      expect(out.dropped).toBe(1)
    })
    it('keeps at most 12', () => {
      const skills: Rec[] = Array.from({ length: 14 }, (_, n) => ({
        id: `rec_s${n}`,
        kind: 'skill',
        name: `Skill ${String.fromCharCode(65 + n)}`,
        prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
        updatedAt: 'x'
      }))
      const out = only(
        skills.map((s) => ({ section: 'skills' as const, text: (s as { name: string }).name, restsOn: [s.id] })),
        input({ records: [...RESUME_RECORDS, ...skills] })
      )
      expect(out.lines).toHaveLength(12)
      expect(out.dropped).toBe(2)
      expect(texts(out)[0]).toBe('Skill A')
    })
  })
})

describe('writeResume check: made-up facts without digits', () => {
  const dropped = (l: Partial<Line>, i?: ResumeInput) => {
    const out = only([l], i)
    expect(out.lines).toEqual([])
    return out.dropped
  }
  const exp = (text: string, restsOn = ['rec_ach_pricing']): Partial<Line> => ({
    section: 'experience',
    positionId: 'rec_pos_senior',
    restsOn,
    text
  })
  it('drops the review probes', () => {
    expect(dropped(exp('Led the usage-based pricing migration at Google using Kubernetes and Salesforce CPQ.'))).toBe(1)
    expect(
      dropped(
        exp('Owned the global payments platform and billing infrastructure for all enterprise customers.', [
          'rec_pos_senior'
        ])
      )
    ).toBe(1)
    expect(
      dropped({ section: 'summary', text: 'VP of Product with an MBA from Stanford.', restsOn: ['rec_person'] })
    ).toBe(1)
    expect(dropped(exp('Increased revenue sixty percent and doubled conversion.'))).toBe(1)
  })
  it('keeps what the records and skills hold', () => {
    expect(only([exp('Led B2B pricing at Northwind Labs.')]).lines).toHaveLength(0) // B2B is nowhere
    expect(only([exp('Led pricing at Northwind Labs and moved plans in March.')]).lines).toHaveLength(1)
    expect(
      only([
        {
          section: 'summary',
          text: 'Product manager in Austin, TX with SQL.',
          restsOn: ['rec_person', 'rec_pos_senior']
        }
      ]).lines
    ).toHaveLength(1)
  })
  it("drops a line that writes the posting's wording onto an achievement that does not have it", () => {
    // The Acme job asks for payments software; the achievement says only pricing.
    const out = only([exp('Ran the payments platform.'), exp('Ran the pricing platform.')])
    expect(texts(out)).toEqual(['Ran the pricing platform.'])
    expect(out.dropped).toBe(1)
  })
  it("keeps the posting's wording where the records have it", () => {
    const records = RESUME_RECORDS.map((r) =>
      r.id === 'rec_ach_pricing'
        ? ({ ...r, text: `${(r as { text: string }).text}, including payments and billing` } as Rec)
        : r
    )
    expect(only([exp('Ran payments and billing for the pricing migration.')], input({ records })).lines).toHaveLength(1)
  })
  it('does not count generic posting words against a line', () => {
    expect(only([exp('Led the product pricing migration across teams for customers.')]).lines).toHaveLength(1)
  })
})

describe('what the check left out, and why (#52)', () => {
  const exp = (text: string) => ({
    section: 'experience' as const,
    positionId: 'rec_pos_senior',
    restsOn: ['rec_ach_pricing'],
    text
  })
  it('says which figure or name a line used that its facts do not have', () => {
    const out = only([
      exp('Led the migration to usage-based pricing for 99 accounts'),
      exp('Led the migration to Stripe billing')
    ])
    expect(out.left!.map((l) => [l.reason, l.term])).toEqual([
      ['number', undefined],
      ['term', 'Stripe']
    ])
    expect(out.dropped).toBe(2)
  })
  it("names the job's word that no fact uses", () => {
    const out = only([exp('Ran the payments platform migration')])
    expect(out.left![0]).toMatchObject({ reason: 'posting-word', term: 'payments' })
  })
  it('keeps the line Claude wrote, so the person can add the fact in their own words', () => {
    const text = 'Led the migration to Stripe billing'
    expect(only([exp(text)]).left![0]).toMatchObject({ text, section: 'experience' })
  })
})
