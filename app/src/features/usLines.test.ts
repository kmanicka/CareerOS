// The US lines (#505, PRD v2.5 D2): the work, pay and screen prep words are for the US only.
import { describe, expect, it } from 'vitest'
import { dealBreakers } from '../domain/dealBreakers'
import type { Direction, Target } from '../model/types'
import { BASE as JORDAN } from '../test/eval/personas'
import { TARGET } from '../test/fixtures/resumeFixtures'
import { guidedEngine } from './chat/engine'
import { BY_HAND, PREP_LINES, WORK_ASKED } from './chat/copy'
import { prepLines } from './chat/screenPrep'
import { PAY_CURRENCIES_DIFFER, PAY_HELP, WORK_HELP, WORK_QUESTION, dealBreakerQuestion } from './messages'

const WORK = {
  id: 'r_work',
  text: 'Must be authorized to work in the country of the role',
  tier: 'gate' as const,
  quote: 'q'
}
const floor = (limits: string): Direction => ({ wants: '', limits, skipped: false })

describe('the work question', () => {
  it('asks about authorization in the US, never citizenship, with sponsorship apart', () => {
    expect(WORK_QUESTION).toBe('Are you authorized to work in the US?')
    expect(WORK_ASKED).toBe(WORK_QUESTION)
    expect(WORK_HELP).toContain('don’t need to say which')
    expect(WORK_HELP).toContain('Sponsorship is a separate question.')
  })

  it('is the US one whatever country the posting names', () => {
    const job: Target = { ...TARGET, requirements: [{ ...WORK, text: 'Authorized to work in Canada' }] }
    const work = dealBreakers(job, JORDAN, [], null, new Date()).find((d) => d.check === 'work')!
    expect(work.key).toBe('work-authorization')
    expect(dealBreakerQuestion(work, 'Acme').title).toBe(WORK_QUESTION)
    expect(dealBreakerQuestion(work, 'Acme').help).toBe(WORK_HELP)
  })
})

describe('pay', () => {
  it('says the period and what to check, in US dollars', () => {
    expect(PAY_HELP).toContain('in US dollars')
    expect(PAY_HELP).toMatch(/salary|rate/)
  })

  it('a floor with no currency mark is in dollars, and is compared with a dollar range', () => {
    const job: Target = { ...TARGET, pay: '$150,000 - $180,000' }
    const pay = dealBreakers(job, JORDAN, [], floor('Nothing under 140k'), new Date()).find((d) => d.check === 'pay')!
    expect(pay).toMatchObject({ state: 'met', floor: '$140,000' })
  })

  it('a range in another currency is never compared with a dollar floor, and the question says so', () => {
    const job: Target = { ...TARGET, pay: '£60,000 - £70,000' }
    const pay = dealBreakers(job, JORDAN, [], floor('Nothing under $90k'), new Date()).find((d) => d.check === 'pay')!
    expect(pay).toMatchObject({ state: 'unknown', currencies: 'differ' })
    expect(pay).not.toHaveProperty('floor')
    expect(dealBreakerQuestion(pay, 'Acme').sub).toBe(PAY_CURRENCIES_DIFFER)
    expect(prepLines(job, [], floor('Nothing under $90k'), undefined).at(-1)!.text).toContain(PAY_CURRENCIES_DIFFER)
  })
})

describe('screen prep', () => {
  it('labels and words the work line for the US', () => {
    const job: Target = { ...TARGET, requirements: [WORK, ...TARGET.requirements] }
    const lines = prepLines(job, [], null, undefined)
    expect(lines[0].label).toBe('Work authorization')
    const yes = prepLines(
      job,
      [
        {
          key: 'work-authorization',
          kind: 'work-authorization',
          asked: 'q',
          answer: 'yes',
          updatedAt: '2026-12-01T00:00:00.000Z'
        }
      ],
      null,
      undefined
    )
    expect(yes[0].text).toBe('You said you are authorized to work in the US.')
  })

  it('shows a notice period given before 2.5, and says when there is none', () => {
    const notice = (n?: '2-weeks') => prepLines(TARGET, [], null, n).find((l) => l.key === 'notice')!.text
    expect(notice('2-weeks')).toBe('You can start in 2 weeks.')
    expect(notice()).toBe(PREP_LINES.noticeUnknown)
  })
})

describe("the place line beside the person's home (#471)", () => {
  it('a hybrid office in another city asks the person for their own answer; a remote job or the same city does not', () => {
    const job: Target = { ...TARGET, location: 'Chicago, IL (hybrid, 2 days in office)' }
    const place = (t: Target, home?: string) =>
      prepLines(t, [], null, undefined, home).find((l) => l.label === PREP_LINES.placeLabel)!
    expect(place(job, 'Austin, TX').text).toContain('Your profile says you live in Austin, TX')
    expect(place(job, 'Austin, TX').text).toContain('That answer is yours to give.')
    expect(place(job, 'Chicago, IL').text).not.toContain('you live in')
    expect(place({ ...TARGET, location: 'Remote (US)' }, 'Austin, TX').text).not.toContain('you live in')
    expect(place(job).text).not.toContain('you live in')
  })
})

describe('questions about other countries', () => {
  it('get no country lines: the coach says it can’t answer those yet (#505)', () => {
    const ctx = { coach: 'career' as const, records: JORDAN }
    for (const text of ['What counts as Canadian experience?', 'What goes on a UK CV?']) {
      const said = JSON.stringify(
        guidedEngine.answer({ id: 'm', at: '', from: 'person', blocks: [{ kind: 'words', text }] }, ctx)
      )
      expect(said).toContain(BY_HAND)
      expect(said).not.toMatch(/GOV\.UK|province|NMC/)
    }
  })
})
