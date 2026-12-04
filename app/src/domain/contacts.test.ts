import { describe, expect, it } from 'vitest'
import type { Contact, Rec } from '../model/types'
import { aRecord, aTarget } from '../test/builders'
import { contactNameAt, jobForContact, listContacts, sameCompany, spellingsOf } from './contacts'

const ibm = {
  ...aRecord('position', { id: 'p1', organization: 'International Business Machines', title: 'Engineer' }),
  aliases: ['IBM']
}
const sam: Contact = { id: 'c1', name: 'Sam Lee', company: 'IBM', quote: 'q', addedAt: '', updatedAt: '' }

describe('the same company', () => {
  it('ignores case, accents, punctuation and "Inc"', () => {
    expect(sameCompany('Nestlé S.A.', 'nestle s a', [])).toBe(true)
    expect(sameCompany('Nestle', 'Nestlé', [])).toBe(true)
    expect(sameCompany('Acme, Inc.', 'ACME', [])).toBe(true)
    expect(sameCompany('Acme Analytics', 'Acme', [])).toBe(false)
    expect(sameCompany('', '', [])).toBe(false)
  })

  it('matches through a spelling the person saved, both ways, and only within one group', () => {
    const spellings = spellingsOf([ibm as Rec])
    expect(spellings).toEqual([['International Business Machines', 'IBM']])
    expect(sameCompany('IBM', 'International Business Machines', spellings)).toBe(true)
    expect(sameCompany('International Business Machines Corp', 'ibm', spellings)).toBe(true)
    expect(sameCompany('IBM', 'International Business Machines', [])).toBe(false)
    expect(sameCompany('IBM', 'Accenture', [...spellings, ['Accenture', 'ACN']])).toBe(false)
  })

  it('takes spellings only from roles and schools that are not rejected', () => {
    const rejected = { ...ibm, prov: { ...ibm.prov, review: 'rejected' as const } }
    const skill = { ...aRecord('skill', { id: 's1', name: 'Kubernetes' }), aliases: ['K8s'] }
    const school = { ...aRecord('education', { id: 'e1', school: 'Université de Montréal' }), aliases: ['UdeM'] }
    expect(
      spellingsOf([
        rejected,
        skill,
        school,
        aRecord('position', { id: 'p2', organization: 'Acme', title: 'Lead' })
      ] as Rec[])
    ).toEqual([['Université de Montréal', 'UdeM']])
  })
})

describe('the contact at a job’s company', () => {
  it('finds a contact through a saved spelling of the company', () => {
    const job = aTarget({ company: 'International Business Machines' })
    expect(contactNameAt(job, [sam], spellingsOf([ibm as Rec]))).toBe('Sam Lee')
    expect(contactNameAt(job, [sam], [])).toBeUndefined()
  })
})

describe('listContacts', () => {
  it('gives only each contact’s id, never a name, company, role, how or note', () => {
    const listed = listContacts([{ ...sam, role: 'Engineer', how: 'Worked together', note: 'Owes me a coffee' }])
    expect(listed).toEqual([{ id: 'c1' }])
    const text = JSON.stringify(listed)
    for (const word of ['Sam', 'Lee', 'IBM', 'Engineer', 'Worked', 'coffee']) expect(text).not.toContain(word)
  })
})

describe('the job a note to a contact is about', () => {
  const at = (id: string, addedAt: string, over: Parameters<typeof aTarget>[0] = {}) =>
    aTarget({ id, company: 'IBM', addedAt, ...over })
  it('is the most recent job at their company still to apply for', () => {
    const jobs = [
      at('old', '2026-10-01T00:00:00.000Z'),
      at('newer', '2026-11-01T00:00:00.000Z'),
      at('applied', '2026-11-20T00:00:00.000Z', { status: 'Applied' }),
      aTarget({ id: 'elsewhere', company: 'Globex', addedAt: '2026-11-25T00:00:00.000Z' })
    ]
    expect(jobForContact(sam, jobs, [])?.id).toBe('newer')
  })
  it('is the most recent one when none is still to apply for, and none without a job there', () => {
    const jobs = [
      at('a', '2026-10-01T00:00:00.000Z', { status: 'Applied' }),
      at('b', '2026-11-01T00:00:00.000Z', { status: 'Interviewing' })
    ]
    expect(jobForContact(sam, jobs, [])?.id).toBe('b')
    expect(jobForContact(sam, [aTarget({ company: 'Globex' })], [])).toBeUndefined()
  })
  it('matches the company through a saved spelling', () => {
    const job = aTarget({ id: 'ibm', company: 'International Business Machines' })
    expect(jobForContact(sam, [job], spellingsOf([ibm as Rec]))?.id).toBe('ibm')
  })
})
