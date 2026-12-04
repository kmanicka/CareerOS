// The LinkedIn connections import's parser and rules (#528, PRD v2.5 7.4), with malformed files.
import { describe, expect, it } from 'vitest'
import type { Contact } from '../../model/types'
import { AT, aTarget } from '../../test/builders'
import {
  MAX_FILE_CHARS,
  MAX_ROWS,
  atSavedJobs,
  contactOf,
  isHad,
  monthYear,
  parseCsv,
  readConnections,
  searchRows,
  type Connection
} from './linkedin'

// LinkedIn's export as it comes: notes, a blank line, then the header.
const NOTES =
  'Notes:\n"When exporting your connection data, you may notice that some of the email addresses are missing. You will only see email addresses for connections who have allowed it, here https://www.linkedin.com/psettings/privacy/email"\n\n'
const HEAD = 'First Name,Last Name,URL,Email Address,Company,Position,Connected On\n'
const file = (...rows: string[]) => NOTES + HEAD + rows.join('\n')

describe('parseCsv', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks, and every line ending', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n"two\nlines",,x\rlast')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['two\nlines', '', 'x'],
      ['last']
    ])
  })
  it('drops a byte-order mark and blank lines, and keeps an unclosed quote to the end', () => {
    expect(parseCsv('﻿a,b\n\n\nc,d\n')).toEqual([
      ['a', 'b'],
      ['c', 'd']
    ])
    expect(parseCsv('a,"open\nstill')).toEqual([['a', 'open\nstill']])
    expect(parseCsv('')).toEqual([])
  })
})

describe('readConnections', () => {
  it('skips the notes before the header and keeps name, company and position, never the email or the link', () => {
    const r = readConnections(
      file(
        'Grace,Liu,https://www.linkedin.com/in/grace,grace@example.com,Stripe,"Engineering Manager, Payments",04 Apr 2022',
        'Chloe,Nguyen,https://www.linkedin.com/in/chloe,,Datadog,Technical Recruiter,12 Sep 2026'
      )
    )
    expect(r).toEqual({
      ok: true,
      noCompany: 0,
      rows: [
        {
          at: 0,
          name: 'Grace Liu',
          company: 'Stripe',
          position: 'Engineering Manager, Payments',
          connected: '04 Apr 2022'
        },
        { at: 1, name: 'Chloe Nguyen', company: 'Datadog', position: 'Technical Recruiter', connected: '12 Sep 2026' }
      ]
    })
    expect(JSON.stringify(r)).not.toMatch(/example\.com|linkedin\.com\/in/)
  })
  it('finds the columns in any order and case, with no Connected On', () => {
    const r = readConnections('position,COMPANY,last name,first name\nSRE, Stripe ,Whitaker,Ben\n')
    expect(r).toEqual({
      ok: true,
      noCompany: 0,
      rows: [{ at: 0, name: 'Ben Whitaker', company: 'Stripe', position: 'SRE', connected: '' }]
    })
  })
  it('drops a row with no name, counts one with no company, and copes with short rows', () => {
    const r = readConnections(file(',,url,,Acme,PM,01 Jan 2020', 'Ana,Ruiz,url,,,Engineer,01 Jan 2020', 'Jo'))
    expect(r).toEqual({ ok: true, noCompany: 2, rows: [] })
  })
  it('cuts a field to the most a contact keeps', () => {
    const r = readConnections(file(`${'A'.repeat(200)},B,,,Acme,PM,`))
    expect(r.ok && r.rows[0].name.length).toBe(120)
  })
  it('says what is wrong with a file that is not the connections file, is empty or is too big', () => {
    expect(readConnections('FROM,TO,DATE,CONTENT\nme,you,today,hi')).toEqual({ ok: false, problem: 'columns' })
    expect(readConnections('not a csv at all')).toEqual({ ok: false, problem: 'columns' })
    expect(readConnections('')).toEqual({ ok: false, problem: 'columns' })
    expect(readConnections(NOTES + HEAD)).toEqual({ ok: false, problem: 'empty' })
    expect(readConnections('x'.repeat(MAX_FILE_CHARS + 1))).toEqual({ ok: false, problem: 'big' })
    expect(readConnections(HEAD + 'A,B,,,C,D,\n'.repeat(MAX_ROWS + 1))).toEqual({ ok: false, problem: 'big' })
  })
})

const row = (at: number, name: string, company: string, position = ''): Connection => ({
  at,
  name,
  company,
  position,
  connected: ''
})
const contact = (name: string, company: string): Contact => ({ id: name, name, company, addedAt: AT, updatedAt: AT })

describe('the pick list', () => {
  it('shows LinkedIn’s day as month and year, and any other form as it is', () => {
    expect(monthYear('03 Dec 2026')).toBe('Dec 2026')
    expect(monthYear('3 September 2021')).toBe('Sep 2021')
    expect(monthYear('2021-09-03')).toBe('2021-09-03')
  })
  it('marks someone already a contact: the same name, ignoring case and accents, at the same company', () => {
    const had = [contact('José Ruiz', 'Stripe, Inc.')]
    expect(isHad(row(0, 'jose ruiz', 'Stripe'), had, [])).toBe(true)
    expect(isHad(row(0, 'José Ruiz', 'Datadog'), had, [])).toBe(false)
    expect(isHad(row(0, 'José Ruis', 'Stripe'), had, [])).toBe(false)
  })
  it('searches name, company and position', () => {
    const rows = [row(0, 'Ana Ruiz', 'Airbnb', 'Backend'), row(1, 'Ben', 'Stripe', 'SRE')]
    expect(searchRows(rows, 'ruíz').map((r) => r.at)).toEqual([0])
    expect(searchRows(rows, 'sre').map((r) => r.at)).toEqual([1])
    expect(searchRows(rows, '  ')).toBe(rows)
  })
  it('keeps the rows at a company of a saved job, naming each company once, other spellings too', () => {
    const rows = [row(0, 'A', 'Stripe'), row(1, 'B', 'Meta'), row(2, 'C', 'stripe inc'), row(3, 'D', 'FB')]
    const targets = [aTarget({ company: 'Stripe' }), aTarget({ id: 't2', company: 'Facebook' })]
    expect(atSavedJobs(rows, targets, [['Facebook', 'FB']])).toEqual({
      rows: [rows[0], rows[2], rows[3]],
      companies: ['Stripe', 'Facebook']
    })
  })
  it('makes a contact of name, company and position, with relationship and warmth left for the person', () => {
    expect(contactOf(row(4, 'Ana Ruiz', 'Airbnb', 'Engineer'), 'contact_1', AT)).toEqual({
      id: 'contact_1',
      name: 'Ana Ruiz',
      company: 'Airbnb',
      role: 'Engineer',
      addedAt: AT,
      updatedAt: AT
    })
    expect(contactOf(row(4, 'Ana', 'Airbnb'), 'c', AT)).not.toHaveProperty('role')
  })
})
