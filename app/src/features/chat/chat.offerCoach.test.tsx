// The Offer coach (#360, docs/specs/offers.md, Negotiation): replies to an offer built by code (saying yes as it is,
// questions first, or one ask in the person's own words), and code's "not advice" line after a legal or tax question.
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Draft, Offer, Rec } from '../../model/types'
import { AT, aConversation, aCoachMessage, aRecord, fakeRuntime, seededRepo } from '../../test/builders'
import { openChat } from '../../test/screens/chat'
import { createChatStore } from './chatStore'
import {
  ACCEPT_YES,
  COUNTER_HINT,
  COUNTER_OPEN,
  NEEDS_ASK,
  NOT_BENEFITS_ADVICE,
  NOT_FOR_SEVERANCE,
  NOT_LEGAL_ADVICE,
  NOT_TAX_ADVICE,
  NOT_VISA_ADVICE,
  OFFER_DRAFT_GONE,
  OFFER_HELLO,
  OFFER_QUESTIONS,
  SAYS_ASK,
  YOU_SEND_IT
} from './copy'
import { buildDraft, draftRules, offerQuestions, resolveDraft, type DraftCard } from './drafts'
import { notAdviceFor } from './notAdvice'

const POS = aRecord('position', {
  id: 'pos',
  organization: 'Northwind',
  title: 'Product Manager',
  start: '2020',
  review: 'confirmed'
})
const WIN = aRecord('achievement', {
  id: 'ach',
  positionId: 'pos',
  text: 'Cut churn by 12%',
  numbers: ['12%'],
  review: 'confirmed'
})
const RECORDS: Rec[] = [POS, WIN]
const ACME: Offer = {
  id: 'offer_acme',
  company: 'Acme',
  role: 'Senior PM',
  items: [
    { kind: 'base', amount: 180000, currency: 'USD', period: 'year' },
    { kind: 'target-bonus', amount: 20000, currency: 'USD', period: 'year' },
    { kind: 'equity', amount: 4000, period: 'once', label: 'RSUs' }
  ],
  createdAt: AT,
  updatedAt: AT
}
const card = (kind: DraftCard['kind'], over: Partial<DraftCard> = {}): DraftCard => ({
  kind,
  targetId: '',
  offerId: ACME.id,
  facts: kind === 'counter' ? ['ach'] : [],
  leftOut: [],
  ...over
})
const draft = (c: DraftCard) => {
  const paras = buildDraft(c, { to: null, records: RECORDS, today: new Date(AT), offer: ACME })
  const r = resolveDraft(paras, c, RECORDS)
  return { r, rules: draftRules(c, c.edited ?? r.text, r, { to: null }) }
}

describe('replies to an offer, built by code (#360)', () => {
  it('saying yes as it is: thanks, accepts, asks the next step, and uses no facts', () => {
    const { r, rules } = draft(card('accept'))
    expect(r.text).toContain('Thank you for the offer of the Senior PM role at Acme.')
    expect(r.text).toContain(ACCEPT_YES.trim())
    expect(r.facts).toEqual([])
    expect(rules.every((x) => x.state === 'ok')).toBe(true)
    expect(rules.map((x) => x.text)).toContain(YOU_SEND_IT)
  })
  it('questions first: code picks them from what the offer leaves out', () => {
    expect(offerQuestions(ACME)).toEqual([
      OFFER_QUESTIONS.writing,
      OFFER_QUESTIONS.vesting,
      OFFER_QUESTIONS.targetBonus,
      OFFER_QUESTIONS.start,
      OFFER_QUESTIONS.deadline
    ])
    const vested = {
      ...ACME,
      items: [{ kind: 'equity' as const, amount: 4000, period: 'once' as const, vesting: '4 years', cliff: '1 year' }]
    }
    expect(offerQuestions(vested)).not.toContain(OFFER_QUESTIONS.vesting)
    expect(offerQuestions(vested)).not.toContain(OFFER_QUESTIONS.targetBonus)
    const { r } = draft(card('questions'))
    expect(r.text).toContain(`- ${OFFER_QUESTIONS.deadline}`)
    // No figure CareerOS chose: the only digits are none at all.
    expect(r.text).not.toMatch(/\d/)
  })
  it('a counter waits for the person’s own ask, then holds it as they wrote it, with one confirmed fact and an easy no', () => {
    const waiting = draft(card('counter'))
    expect(waiting.r.pending).toBe(1)
    expect(waiting.rules).toContainEqual({ state: 'waiting', text: NEEDS_ASK })
    const asked = draft(card('counter', { newThing: 'Could the base be USD 190,000?' }))
    expect(asked.r.text).toContain('Could the base be USD 190,000?')
    expect(asked.r.text).toContain('Cut churn by 12%.')
    expect(asked.r.text).toContain(COUNTER_OPEN)
    expect(asked.rules).toContainEqual({ state: 'ok', text: SAYS_ASK })
    expect(asked.r.facts).toEqual(['ach'])
  })
  it('a counter’s fact waits on the person until it is confirmed', () => {
    const unconfirmed = RECORDS.map((x) => (x.id === 'ach' ? { ...x, prov: { ...x.prov, review: 'unreviewed' } } : x))
    const c = card('counter', { newThing: 'Could the start date be in March?' })
    const r = resolveDraft(
      buildDraft(c, { to: null, records: unconfirmed as Rec[], today: new Date(AT), offer: ACME }),
      c,
      unconfirmed as Rec[]
    )
    expect(r.confirming).toBe(1)
    expect(r.text).not.toContain('Cut churn')
  })
  it('a filler phrase in the person’s edit is flagged', () => {
    const c = card('accept', { edited: 'Hi Sam, I am thrilled to accept. Thanks, Jordan' })
    const { rules } = draft(c)
    expect(rules.some((x) => x.state === 'waiting')).toBe(true)
  })
})

describe('the counter’s ask (#360)', () => {
  it('never invites current or past pay, and says a reason from work is enough', () => {
    expect(COUNTER_HINT).not.toMatch(/current|past|previous|your own numbers/i)
    expect(COUNTER_HINT).toMatch(/the offer’s figures, what you need, or the posting’s range/)
    expect(COUNTER_HINT).toMatch(/A reason from your work is enough\./)
  })
})

describe('the "not advice" line (#360, PRD 9.8)', () => {
  it('is chosen by code from the person’s words', () => {
    expect(notAdviceFor('Is the non-compete in my contract enforceable?')).toEqual([NOT_LEGAL_ADVICE])
    expect(notAdviceFor('How much tax will I pay on the RSUs?')).toEqual([NOT_TAX_ADVICE])
    expect(notAdviceFor('Is the non-compete taxed?')).toEqual([NOT_LEGAL_ADVICE, NOT_TAX_ADVICE])
    expect(notAdviceFor('When do I lose COBRA cover?')).toEqual([NOT_BENEFITS_ADVICE])
    expect(notAdviceFor('Will this job sponsor my visa?')).toEqual([NOT_VISA_ADVICE])
    expect(notAdviceFor('Should I exercise my stock options?')).toEqual([NOT_TAX_ADVICE])
    expect(notAdviceFor('What should I ask about?')).toEqual([])
  })
  it('says the coach is for new offers when the person asks about a severance deal or their exit', () => {
    for (const q of [
      'What does the severance in my contract mean?',
      'I was let go. Is my exit package fair?',
      'Can I claim unemployment while I decide?'
    ])
      expect(notAdviceFor(q)).toEqual([NOT_FOR_SEVERANCE])
    expect(NOT_FOR_SEVERANCE).toMatch(/employment lawyer/)
    expect(NOT_FOR_SEVERANCE).toMatch(/benefits or HR contact/)
  })
  it('reads Claude’s reply too, so a point Claude raises gets the line', () => {
    expect(notAdviceFor('What should I ask about?', 'The vesting may have tax effects for you.')).toEqual([
      NOT_TAX_ADVICE
    ])
    expect(notAdviceFor('Is this a good offer?', 'Check whether the role keeps your visa sponsorship.')).toEqual([
      NOT_VISA_ADVICE
    ])
  })
})

async function start(chat: unknown[]) {
  const rt = fakeRuntime({ ai: { secondOpinion: { verdicts: [] } }, chat } as never)
  const repo = await seededRepo(rt, {
    records: RECORDS,
    offers: [ACME],
    conversations: [aConversation({ id: 'c1', coach: 'offer', messages: [aCoachMessage([OFFER_HELLO], 'h', 'offer')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'offer', chat: true })
  await store.getState().load()
  return { rt, repo, store }
}

describe('the Offer coach in a conversation (#360)', () => {
  it('a counter from draftOfferReply is saved as a draft for the offer; the person’s ask is theirs', async () => {
    const { store, repo, rt } = await start([
      [{ toolCall: { name: 'draftOfferReply', input: { offerId: ACME.id, kind: 'counter' } } }],
      [{ text: 'Here is a counter to edit. Accepting as it is is a good choice too.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'Help me word a counter' }])
    expect(rt.chatCalls[0].tools).toEqual(expect.arrayContaining(['compareOffers', 'draftOfferReply', 'handOver']))
    const [saved] = (await repo.drafts.all()) as Draft[]
    expect(saved).toMatchObject({ kind: 'counter', offerId: ACME.id, targetId: '', facts: ['ach'] })
    const msg = store.getState().conv!.messages.at(-1)!
    await store.getState().answerDraft(msg.id, 'newThing', 'Could the base be USD 190,000?')
    const [answered] = (await repo.drafts.all()) as Draft[]
    expect(answered.newThing).toBe('Could the base be USD 190,000?')
  })

  it('a reply to an offer the person doesn’t have shows no card', async () => {
    const { store, repo } = await start([
      [{ toolCall: { name: 'draftOfferReply', input: { offerId: 'nope', kind: 'accept' } } }],
      [{ text: 'Add the offer first.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'I’d like to accept my offer as it is' }])
    expect(await repo.drafts.all()).toEqual([])
  })

  it('a legal or tax question ends with code’s "not advice" lines; Claude can’t leave them out', async () => {
    const { store } = await start([[{ text: 'Severance terms vary a lot between employers.' }]])
    await store.getState().send([{ kind: 'words', text: 'Is the severance in my contract taxed?' }])
    const blocks = store.getState().conv!.messages.at(-1)!.blocks
    expect(blocks.filter((b) => b.kind === 'note')).toEqual([
      { kind: 'note', text: NOT_FOR_SEVERANCE },
      { kind: 'note', text: NOT_TAX_ADVICE }
    ])
  })
  it('a legal point in Claude’s reply, to a plain question, gets the line too', async () => {
    const { store } = await start([[{ text: 'Ask whether the non-compete applies after you leave.' }]])
    await store.getState().send([{ kind: 'words', text: 'What should I ask about?' }])
    const blocks = store.getState().conv!.messages.at(-1)!.blocks
    expect(blocks.filter((b) => b.kind === 'note')).toEqual([{ kind: 'note', text: NOT_LEGAL_ADVICE }])
  })
})

describe('the reply card on screen (#360)', () => {
  const stored = (over: Partial<Draft>): Draft => ({
    id: 'd1',
    kind: 'accept',
    targetId: '',
    offerId: ACME.id,
    facts: [],
    leftOut: [],
    createdAt: AT,
    updatedAt: AT,
    ...over
  })
  const conv = aConversation({
    id: 'c1',
    coach: 'offer',
    messages: [
      {
        id: 'm1',
        at: AT,
        from: 'coach',
        coach: 'offer',
        blocks: [{ kind: 'card', card: { type: 'draft', draftId: 'd1' } }]
      }
    ]
  })

  it('draws a yes to the offer from its company and role, with Copy, and says the person sends it', async () => {
    await openChat({
      id: 'c1',
      data: { records: RECORDS, offers: [ACME], drafts: [stored({})], conversations: [conv] } as never
    })
    expect(await screen.findByText('Saying yes to Acme')).toBeTruthy()
    expect(screen.getByText(/I’m happy to accept it as it stands/)).toBeTruthy()
    expect(screen.getByText(YOU_SEND_IT)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Copy/ })).toBeTruthy()
  })

  it('says the draft is gone when its offer was removed', async () => {
    await openChat({ id: 'c1', data: { records: RECORDS, drafts: [stored({})], conversations: [conv] } as never })
    expect(await screen.findByText(OFFER_DRAFT_GONE)).toBeTruthy()
  })
})
