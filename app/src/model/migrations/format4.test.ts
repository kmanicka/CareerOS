import { describe, expect, it } from 'vitest'
import { aConversation, aCoachMessage } from '../../test/builders'
import type { Block, Conversation, EligibilityAnswer, Message } from '../types'
import { tidyConversation } from './conversations'
import { usAnswers } from './us'

const answer = (key: string, answer: EligibilityAnswer['answer'] = 'yes'): EligibilityAnswer => ({
  key,
  kind: key.startsWith('sponsorship') ? 'sponsorship' : key.startsWith('work') ? 'work-authorization' : 'relocation',
  asked: key,
  answer,
  updatedAt: 'a'
})
const keys = (as: EligibilityAnswer[]) => as.map((a) => [a.key, a.answer])

describe('usAnswers', () => {
  const all = [
    answer('work-authorization', 'yes'),
    answer('work-authorization@tgt_1', 'with-adjustments'),
    answer('work-authorization:us', 'no'),
    answer('work-authorization:us@tgt_2', 'yes'),
    answer('work-authorization:canada', 'no'),
    answer('sponsorship', 'no'),
    answer('sponsorship@tgt_1', 'yes'),
    answer('relocation', 'yes')
  ]

  it('changes nothing for someone who searched in the US or never said', () => {
    expect(usAnswers(all, 'us')).toBe(all)
    expect(usAnswers(all, undefined)).toBe(all)
  })

  it('gives the US answer the plain key, keeps the other country under its own and asks sponsorship again', () => {
    expect(keys(usAnswers(all, 'india'))).toEqual([
      ['work-authorization:india', 'yes'],
      ['work-authorization:india@tgt_1', 'with-adjustments'],
      ['work-authorization', 'no'],
      ['work-authorization@tgt_2', 'yes'],
      ['work-authorization:canada', 'no'],
      ['relocation', 'yes']
    ])
    expect(keys(usAnswers([answer('work-authorization')], 'elsewhere'))).toEqual([
      ['work-authorization:elsewhere', 'yes']
    ])
  })
})

const replies = (options: string[], picked?: string): Block =>
  ({ kind: 'replies', options, ...(picked ? { picked } : {}) }) as Block
const coach = (id: string, blocks: Block[]): Message => ({ id, at: 'a', from: 'coach', coach: 'career', blocks })
const sentences = (...texts: string[]): Block => ({
  kind: 'sentences',
  items: texts.map((text) => ({ text, facts: [] })),
  leftOut: [],
  checkedAgainst: []
})
const WHERE = ['where-us', 'where-uk', 'where-canada', 'where-india', 'where-australia', 'where-elsewhere']
const MOODS_21 = [
  'mood-laid-off',
  'mood-working',
  'mood-changing',
  'mood-returning',
  'mood-military',
  'mood-new',
  'mood-other',
  'mood-hard'
]
const WELCOME = ['mood-laid-off', 'mood-working', 'mood-new', 'mood-other', 'mood-hard']
const QUESTION = 'Where are you searching? I ask once. It sets what I say about work permits, pay and support.'
const conv = (...messages: Message[]): Conversation => aConversation({ id: 'conv_start', messages })

describe('tidyConversation', () => {
  it('takes a Getting started that stopped at "Where are you searching?" back to the welcome answers', () => {
    const out = tidyConversation(
      conv(
        coach('hello', [sentences('How are things?'), replies(MOODS_21, 'mood-military')]),
        coach('where', [sentences('Your service counts.', QUESTION), replies(WHERE)])
      )
    )
    expect(out?.messages).toEqual([coach('hello', [sentences('How are things?'), replies(WELCOME)])])
  })

  it('takes the buttons and the question out of an answered one, and keeps what followed', () => {
    const after = aCoachMessage(['For now I can read only postings in English.'], 'next')
    const out = tidyConversation(
      conv(
        coach('hello', [replies(MOODS_21, 'mood-working')]),
        coach('where', [sentences('Searching while you work takes care.', QUESTION), replies(WHERE, 'where-uk')]),
        after
      )
    )
    expect(out?.messages).toEqual([
      coach('hello', [replies(MOODS_21, 'mood-working')]),
      coach('where', [sentences('Searching while you work takes care.')]),
      after
    ])
  })

  it('leaves the question unanswered in the middle of a conversation, without its buttons', () => {
    const later = aCoachMessage(['Sure.'], 'later')
    const out = tidyConversation(
      conv(
        coach('hello', [replies(MOODS_21, 'mood-new')]),
        coach('where', [sentences(QUESTION), replies(WHERE)]),
        later
      )
    )
    expect(out?.messages.map((m) => m.id)).toEqual(['hello', 'later'])
  })

  it('names the startup CTO in a mock whose interviewer 2.5 deleted, and keeps the rest of the mock', () => {
    const mock = (interviewer: string) =>
      coach('m', [
        {
          kind: 'card',
          card: { type: 'mock', interviewer, turns: [{ question: 'Q?', answer: 'A.' }], ended: 'stopped' }
        } as Block
      ])
    expect(tidyConversation(conv(mock('nhs-ward-manager')))?.messages).toEqual([mock('startup-cto')])
    expect(tidyConversation(conv(mock('startup-cto')))).toBeNull()
  })

  it('changes nothing in a conversation from 2.5', () => {
    expect(tidyConversation(conv(coach('hello', [replies(WELCOME)]), aCoachMessage(['Hi.'])))).toBeNull()
  })
})
