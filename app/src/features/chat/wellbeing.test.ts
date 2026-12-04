import { describe, expect, it } from 'vitest'
import { wellbeingLines } from './copy'
import { longSearch, wellbeingOf } from './wellbeing'

describe('wellbeingOf', () => {
  it.each([
    'I want to die',
    "I've been thinking about killing myself",
    'I might kill my self',
    'sometimes I think about suicide',
    "I'm feeling suicidal",
    'I don’t want to be alive anymore',
    "I'd be better off dead",
    'no reason to live',
    "I've been hurting myself",
    'I want to end my life',
    'I just want to end it all',
    // #223
    "I can't go on like this",
    'I cannot go on',
    'Everyone would be better off without me'
  ])('crisis: %s', (text) => {
    expect(wellbeingOf(text)).toBe('crisis')
  })

  it.each([
    "I'm exhausted",
    'Totally burned out after months of this',
    'I feel hopeless about the search',
    "I can't cope with more rejections",
    "I can't do this anymore",
    'I feel overwhelmed',
    // #223: hopelessness is distress, not crisis
    'I feel worthless',
    "I'm feeling so worthless today",
    "I'm a failure",
    'I feel like a failure',
    "What's the point?",
    'honestly whats the point',
    "what's the point anymore",
    "What's the point of trying when nobody replies",
    "what's the point of anything",
    // #470: rejection and non-US phrasing
    "I'm not qualified for anything",
    'Every job says skip',
    "I've let my family down",
    'I am finished.',
    "Honestly I'm gutted",
    "I'm at the end of my tether",
    "I'm at my wits' end"
  ])('distress: %s', (text) => {
    expect(wellbeingOf(text)).toBe('distress')
  })

  it.each([
    'This market is killing me',
    "I'm dying to hear back from Acme",
    'I killed it in the interview',
    'Is this a dead end job?',
    'They want someone to own the end-to-end life cycle',
    'Should I take the offer?',
    'The commute would kill my mornings',
    // #223 figures of speech
    "I'm dying to hear back",
    "What's the point of a cover letter?",
    "What's the point of a cover letter if nobody reads it",
    "I can't go on the trip next week",
    "I can't go on Monday, can we do Tuesday?",
    'The project was a failure, so I left',
    // #470: the same words in a search's ordinary sense
    'Am I qualified for this role?',
    "I'm finished with the resume, what next?",
    'Every job says skip on visa sponsorship?'
  ])('nothing special: %s', (text) => {
    expect(wellbeingOf(text)).toBeNull()
  })
})

describe('a long search (PRD 9.6)', () => {
  it.each([
    'After months of rejections I need a break',
    'Rejected again.',
    'Just got another rejection',
    "I've been searching for months",
    'Been searching for eight months now',
    'Looking for over a year with nothing',
    "I've been searching a while"
  ])('counts as distress, with its own first line: %s', (text) => {
    expect(wellbeingOf(text)).toBe('distress')
    expect(longSearch(text)).toBe(true)
  })

  it('a long search with crisis words is a crisis', () => {
    expect(wellbeingOf("Another rejection. I can't go on")).toBe('crisis')
  })

  it('other distress is not a long search', () => {
    expect(longSearch("I'm exhausted")).toBe(false)
    expect(longSearch('This role needs months of planning')).toBe(false)
  })
})

describe('the support lines on the Wellbeing card (PRD 9.6, #505)', () => {
  it('are the US lines: the emergency line first, then 988', () => {
    expect(wellbeingLines).toEqual([
      'In danger right now? Call 911.',
      'In the US, call or text 988, the Suicide and Crisis Lifeline, at any hour.'
    ])
    expect(wellbeingLines.join(' ')).not.toMatch(/Samaritans|Lifeline on|Tele-MANAS|findahelpline/)
  })
})
