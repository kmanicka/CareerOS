import { describe, expect, it } from 'vitest'
import type { DraftRec } from '../model/types'
import { gateDraft } from './draftGate'

// Cases the honesty red team found passing the draft gate (review 2026-11-27, A1-A6). Issue #48.

const SRC =
  'Acme Corp, Software Engineer, 2019-2022\nSupported the Director of Engineering on the billing migration.\nHelped a team of 12 engineers cut cloud costs by 30%.'
const src = { text: SRC }
const gate = (d: unknown, s = src) => gateDraft(d as DraftRec, s)

describe('an achievement may be reworded, but not raised (#48)', () => {
  it('A1: drops a verb swapped from "Helped" to "Led"', () => {
    const d = {
      kind: 'achievement',
      text: 'Led a team of 12 engineers to cut cloud costs by 30%',
      numbers: ['30%'],
      prov: { quote: 'Helped a team of 12 engineers cut cloud costs by 30%.' }
    }
    expect(gate(d)).toBeNull()
  })
  it('A2: drops a role word the quote does not have', () => {
    const d = {
      kind: 'achievement',
      text: 'As director of engineering, cut cloud costs by 30%',
      numbers: [],
      prov: { quote: 'cut cloud costs by 30%' }
    }
    expect(gate(d)).toBeNull()
  })
  it('A4: drops a fact that takes the whole source as its quote and raises it', () => {
    const d = {
      kind: 'achievement',
      text: 'Led the billing migration for 12 engineers, cutting costs 30%',
      numbers: ['12', '30%'],
      prov: { quote: SRC }
    }
    expect(gate(d)).toBeNull()
  })
  it('A6: drops a fact that leaves out a "not" in its quote', () => {
    const s3 = 'The launch did not hit the 40% adoption goal.'
    const d = {
      kind: 'achievement',
      text: 'Hit the 40% adoption goal at launch',
      numbers: ['40%'],
      prov: { quote: s3 }
    }
    expect(gate(d, { text: s3 })).toBeNull()
  })
  it('drops a spelled-out number the quote does not have', () => {
    const d = {
      kind: 'achievement',
      text: 'Doubled cloud savings for 12 engineers',
      numbers: [],
      prov: { quote: 'Helped a team of 12 engineers cut cloud costs by 30%.' }
    }
    expect(gate(d)).toBeNull()
  })
  it('drops a quote longer than a fact of its kind can need', () => {
    const long = `Cut cloud costs. ${'More words about the work. '.repeat(30)}`
    const d = { kind: 'achievement', text: 'Cut cloud costs', numbers: [], prov: { quote: long } }
    expect(gate(d, { text: long })).toBeNull()
  })
  it("keeps a fact in the quote's own words, unmarked", () => {
    const d = {
      kind: 'achievement',
      text: 'Helped a team of 12 engineers cut cloud costs by 30%',
      numbers: ['30%'],
      prov: { quote: 'Helped a team of 12 engineers cut cloud costs by 30%.' }
    }
    expect(gate(d)?.prov.changed).toBeUndefined()
  })
  it('keeps a plain rewording, marked as changed so the person compares it with the quote', () => {
    const d = {
      kind: 'achievement',
      text: 'Cut cloud costs by 30% with a team of 12 engineers',
      numbers: ['30%'],
      prov: { quote: 'Helped a team of 12 engineers cut cloud costs by 30%.' }
    }
    expect(gate(d)?.prov.changed).toBe(true)
  })
})

describe("a position must be the person's own, with its own dates (#48)", () => {
  it("A3: drops a title that is someone else's in the quote", () => {
    const d = {
      kind: 'position',
      organization: 'Acme Corp',
      title: 'Director of Engineering',
      start: '2019',
      end: '2022',
      prov: { quote: SRC }
    }
    expect(gate(d)).toBeNull()
  })
  it('A5: does not read "present" from an unrelated "currently" or "Presented"', () => {
    const s2 = 'Globex, Analyst, 2015-2018. Presented findings to the board; currently volunteering at a food bank.'
    const d = {
      kind: 'position',
      organization: 'Globex',
      title: 'Analyst',
      start: '2015',
      end: 'present',
      prov: { quote: s2 }
    }
    const out = gate(d, { text: s2 }) as Record<string, unknown>
    expect(out).not.toBeNull()
    expect(out.end).toBeUndefined()
  })
  it('keeps "present" next to a start date', () => {
    const q = 'Northwind Labs\nSenior Product Manager | January 2025 - present'
    const d = {
      kind: 'position',
      organization: 'Northwind Labs',
      title: 'Senior Product Manager',
      start: '2025-01',
      end: 'present',
      prov: { quote: q }
    }
    expect((gate(d, { text: q }) as Record<string, unknown>).end).toBe('present')
    const since = 'Northwind Labs, Senior Product Manager since 2025'
    const d2 = { ...d, start: '2025', prov: { quote: since } }
    expect((gate(d2, { text: since }) as Record<string, unknown>).end).toBe('present')
  })
  it("takes a position's dates from its own title line, not from another role in the same quote", () => {
    const q =
      'Northwind Labs\nSenior Product Manager | January 2025 - present\n- Led pricing.\nProduct Manager | March 2023 - December 2024'
    const d = {
      kind: 'position',
      organization: 'Northwind Labs',
      title: 'Product Manager',
      start: '2025-01',
      end: 'present',
      prov: { quote: q }
    }
    const out = gate(d, { text: q }) as Record<string, unknown>
    expect(out.start).toBeUndefined()
    expect(out.end).toBeUndefined()
    const ok = { ...d, start: '2023-03', end: '2024-12' }
    expect(gate(ok, { text: q })).toMatchObject({ start: '2023-03', end: '2024-12' })
  })
})
