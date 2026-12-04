// A log entry from the person's own words (#525, PRD v2.5 7.2): which contact, what happened and when, read by code.
import { describe, expect, it } from 'vitest'
import type { Contact } from '../model/types'
import { proposeInteraction } from './interactions'

const AT = '2026-12-01T00:00:00.000Z'
const person = (id: string, name: string): Contact => ({ id, name, company: 'Acme', addedAt: AT, updatedAt: AT })
const PRIYA = person('c_priya', 'Priya Shah')
const MARCUS = person('c_marcus', 'Marcus Chen')
const WILL = person('c_will', 'Will Ortiz')
const CONTACTS = [PRIYA, MARCUS, WILL]
const TODAY = '2026-12-03'
const read = (words: string, contacts = CONTACTS) => proposeInteraction(words, contacts, TODAY)

describe('proposeInteraction', () => {
  it.each([
    ['I had coffee with Priya today', 'c_priya', 'call'],
    ['Called Marcus Chen about the SRE role', 'c_marcus', 'call'],
    ['Messaged Priya on LinkedIn', 'c_priya', 'messaged'],
    ['I sent Marcus a note about the role', 'c_marcus', 'messaged'],
    ['Priya replied!', 'c_priya', 'replied'],
    ['Marcus got back to me', 'c_marcus', 'replied'],
    ['Priya introduced me to her manager', 'c_priya', 'intro'],
    ['Marcus referred me for the Payments role', 'c_marcus', 'referral'],
    ['I thanked Priya for the intro', 'c_priya', 'thanks'],
    ['Sent priya shah a thank-you note', 'c_priya', 'thanks']
  ])('reads “%s”', (words, contactId, kind) => {
    expect(read(words)).toEqual({ contactId, kind, date: TODAY })
  })

  it('is on yesterday when the person says so', () => {
    expect(read('Had lunch with Priya yesterday')).toEqual({ contactId: 'c_priya', kind: 'call', date: '2026-12-02' })
  })

  it.each([
    ['a question', 'Should I message Priya?'],
    ['something still to do', 'I want to message Priya next week'],
    ['no one saved', 'I had coffee with Dana today'],
    ['two people', 'I had coffee with Priya and Marcus'],
    ['a first name that is only a word', 'I will call them, I met someone'],
    ['nothing done', 'Priya works at Acme']
  ])('reads nothing from %s', (_, words) => {
    expect(read(words)).toBeNull()
  })

  it('needs a first name only one contact has, and the full name tells two apart', () => {
    const other = person('c_priya2', 'Priya Nair')
    expect(read('I had coffee with Priya', [PRIYA, other])).toBeNull()
    expect(read('I had coffee with Priya Nair', [PRIYA, other])).toMatchObject({ contactId: 'c_priya2' })
  })
})
