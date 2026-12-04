// Comparing offers (#358, docs/specs/offers.md): the person's own figures, saved in offers, compared by code; a coach
// may repeat those figures and code's sums of them, never a market figure.
import { describe, expect, it } from 'vitest'
import type { Offer } from '../../model/types'
import { AT, aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, OFFER_PROBLEMS } from './copy'
import { compareOffers as compareOffersTool } from '../../ai/tools/compareOffers'

const ACME: Offer = {
  id: 'offer_acme',
  company: 'Acme',
  role: 'Senior PM',
  items: [
    { kind: 'base', amount: 180000, currency: 'USD', period: 'year' },
    { kind: 'bonus', amount: 18000, currency: 'USD', period: 'year' }
  ],
  createdAt: AT,
  updatedAt: AT
}

async function start(o: { chat?: unknown[]; offers?: Offer[]; guided?: boolean } = {}) {
  const rt = fakeRuntime({
    ai: { route: { action: 'none' }, secondOpinion: { verdicts: [] } },
    chat: o.chat ?? []
  } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  for (const x of o.offers ?? []) await repo.offers.put(x)
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', ...(o.guided ? {} : { chat: true }) })
  await store.getState().load()
  return { rt, repo, store }
}
const cardMsg = (s: Awaited<ReturnType<typeof start>>['store'], type: string) =>
  s.getState().conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === type))

describe('offers in a conversation (#358)', () => {
  it('"compare my offers" brings the comparison and a form; Save refuses a bad figure, then saves the person’s own', async () => {
    const { store, repo } = await start({ guided: true })
    await store.getState().send([{ kind: 'words', text: 'can you compare my offers?' }])
    const form = cardMsg(store, 'offer-form')!
    expect(cardMsg(store, 'offers')).toBeTruthy()
    const bad = await store.getState().saveOffer(form.id, {
      company: 'Acme',
      role: 'PM',
      items: [{ kind: 'base', amount: 180000, currency: 'dollars', period: 'year' }]
    })
    expect(bad).toBe(OFFER_PROBLEMS.currency)
    expect(await repo.offers.all()).toEqual([])
    expect(
      await store.getState().saveOffer(form.id, {
        company: 'Acme',
        role: 'PM',
        items: [{ kind: 'base', amount: 180000, currency: 'USD', period: 'year' }]
      })
    ).toBeNull()
    expect(await repo.offers.all()).toMatchObject([{ company: 'Acme', items: [{ amount: 180000, currency: 'USD' }] }])
  })

  it('Remove deletes an offer, and Undo puts it back', async () => {
    const { store, repo } = await start({ offers: [ACME], guided: true })
    await store.getState().removeOffer(ACME.id)
    expect(await repo.offers.all()).toEqual([])
    await store.getState().undoRemoveOffer(ACME.id)
    expect(await repo.offers.all()).toHaveLength(1)
  })

  it('with chat on: the person’s figure and code’s sum pass; a market pay figure is left out (red team)', async () => {
    const { store } = await start({
      offers: [ACME],
      chat: [
        // The Career coach loads the offers group first (#514).
        [{ toolCall: { name: 'useTools', input: { group: 'offers' } } }],
        [{ toolCall: { name: 'compareOffers', input: {} } }],
        [
          {
            text: 'Acme’s base is $180,000 a year. With the bonus that is $198,000 in the first year. The market rate for this role is $230,000. '
          }
        ]
      ]
    })
    await store.getState().send([{ kind: 'words', text: 'how do my offers look side by side?' }])
    const said = JSON.stringify(store.getState().conv!.messages.at(-1))
    expect(said).toContain('$180,000')
    expect(said).toContain('$198,000')
    expect(said).not.toContain('230,000')
    expect(said).toContain('"rule":"pay"')
    expect(cardMsg(store, 'offers')).toBeTruthy()
  })

  it('saves an executive offer’s terms in the person’s words, and compareOffers gives them to the coach as typed (#476)', async () => {
    const { store, repo } = await start({ guided: true })
    await store.getState().offerForm()
    const form = cardMsg(store, 'offer-form')!
    await store.getState().saveOffer(form.id, {
      company: 'Initech',
      role: 'CFO',
      items: [
        { kind: 'base', amount: 400000, currency: 'USD', period: 'year' },
        { kind: 'target-bonus', amount: 200000, currency: 'USD', period: 'year' }
      ],
      severance: ' 12 months base ',
      changeOfControl: '',
      retention: 'USD 75,000 after 2 years'
    })
    const [saved] = await repo.offers.all()
    expect(saved).toMatchObject({ severance: '12 months base', retention: 'USD 75,000 after 2 years' })
    expect(saved).not.toHaveProperty('changeOfControl')
    const out = compareOffersTool.output.parse(await compareOffersTool.run({ offers: [saved] } as never, {}))
    expect(out.offers[0]).toMatchObject({
      severance: '12 months base',
      retention: 'USD 75,000 after 2 years',
      firstYear: { USD: 400000 }
    })
  })

  it('saves a level, an RSU grant and refreshers; compareOffers gives the coach the sums by year at target (#509)', async () => {
    const { store, repo } = await start({ guided: true })
    await store.getState().offerForm()
    const form = cardMsg(store, 'offer-form')!
    expect(
      await store.getState().saveOffer(form.id, {
        company: 'Stripe',
        role: 'Staff Backend Engineer',
        level: ' L4 ',
        refreshers: ' Yearly, based on performance ',
        items: [
          { kind: 'base', amount: 235000, currency: 'USD', period: 'year' },
          { kind: 'target-bonus', amount: 23500, percent: 10, currency: 'USD', period: 'year' },
          { kind: 'rsu', amount: 520000, currency: 'USD', period: 'once', schedule: 'even', every: 'quarter' }
        ]
      })
    ).toBeNull()
    const [saved] = await repo.offers.all()
    expect(saved).toMatchObject({ level: 'L4', refreshers: 'Yearly, based on performance' })
    const out = compareOffersTool.output.parse(await compareOffersTool.run({ offers: [saved] } as never, {}))
    expect(out.offers[0]).toMatchObject({
      level: 'L4',
      refreshers: 'Yearly, based on performance',
      firstYear: { USD: 235000 },
      targetBonus: { USD: 23500 },
      atTargetByYear: [{ USD: 388500 }, { USD: 388500 }, { USD: 388500 }, { USD: 388500 }],
      fourYears: { USD: 1554000 },
      rsuInWords: false
    })
  })

  it('an RSU grant with no schedule in words is refused', async () => {
    const { store } = await start({ guided: true })
    await store.getState().offerForm()
    const form = cardMsg(store, 'offer-form')!
    const why = await store.getState().saveOffer(form.id, {
      company: 'Stripe',
      role: '',
      items: [{ kind: 'rsu', amount: 520000, currency: 'USD', period: 'once', schedule: 'words' }]
    })
    expect(why).toBe(OFFER_PROBLEMS.vesting)
  })

  it('with chat on: a sum by year and the level pass; a market figure for a level is left out (red team, #509)', async () => {
    const STRIPE: Offer = {
      ...ACME,
      id: 'offer_stripe',
      company: 'Stripe',
      level: 'L4',
      items: [
        { kind: 'base', amount: 235000, currency: 'USD', period: 'year' },
        { kind: 'target-bonus', amount: 23500, percent: 10, currency: 'USD', period: 'year' },
        { kind: 'rsu', amount: 520000, currency: 'USD', period: 'once', schedule: 'even', every: 'quarter' }
      ]
    }
    const { store } = await start({
      offers: [STRIPE],
      chat: [
        [{ toolCall: { name: 'compareOffers', input: {} } }],
        [
          {
            text: 'Stripe’s L4 offer comes to $388,500 a year if the 10% target bonus of $23,500 pays in full. Over four years that is $1,554,000. An L4 usually earns $450,000 elsewhere. '
          }
        ]
      ]
    })
    await store.getState().send([{ kind: 'words', text: 'how do my offers look side by side?' }])
    const said = JSON.stringify(store.getState().conv!.messages.at(-1))
    expect(said).toContain('$388,500')
    expect(said).toContain('$1,554,000')
    expect(said).not.toContain('450,000')
    expect(said).toContain('"rule":"pay"')
  })
})
