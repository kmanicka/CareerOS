// Shared resume data for the export tests: Jordan's lines for the Acme job, and ways to read a file back.
// Only tests import this file.
import { expect } from 'vitest'
import { extractText } from '../ingest/extractText'
import type { Rec, ResumeDoc, ResumeLine } from '../model/types'
import { codeLines } from '../export/resumeModel'
import { RESUME_RECORDS, TARGET } from './fixtures/resumeFixtures'

export const L = (
  id: string,
  section: ResumeLine['section'],
  text: string,
  restsOn: string[],
  positionId?: string
): ResumeLine => ({ id, section, text, restsOn, needsConfirm: false, ...(positionId ? { positionId } : {}) })

export const LINES: ResumeLine[] = [
  L('l1', 'summary', 'Product manager who moved customers to usage-based pricing.', [
    'rec_ach_pricing',
    'rec_pos_senior'
  ]),
  L(
    'l2',
    'experience',
    'Led the migration to usage-based pricing and added $2.4M ARR in two quarters.',
    ['rec_ach_pricing'],
    'rec_pos_senior'
  ),
  L(
    'l3',
    'experience',
    'Raised trial-to-active conversion from 31% to 37% across 14 experiments.',
    ['rec_ach_conv'],
    'rec_pos_growth'
  ),
  L(
    'l4',
    'experience',
    'Shipped self-serve dashboards and cut analyst ticket volume by 40%.',
    ['rec_ach_dash'],
    'rec_pos_dash'
  ),
  L('l5', 'skills', 'SQL', ['rec_skill_sql']),
  L('l6', 'skills', 'Pricing and packaging', ['rec_skill_pricing']),
  ...codeLines(RESUME_RECORDS).map((l, i) => ({ ...l, id: `c${i}` }))
]
export const DOC: ResumeDoc = { id: 'res_1', targetId: TARGET.id, lines: LINES, createdAt: '2026-11-03T00:00:00.000Z' }
export const withRec = (id: string, patch: Record<string, unknown>): Rec[] =>
  RESUME_RECORDS.map((r) => (r.id === id ? ({ ...r, ...patch } as Rec) : r))
export const rejected = (id: string): Rec[] =>
  RESUME_RECORDS.map((r) => (r.id === id ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r))

export function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer))
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(blob)
  })
}
export async function readBack(blob: Blob, name: string): Promise<string> {
  const r = await extractText(new File([blob], name))
  if (!r.ok) throw new Error(`could not read ${name}: ${r.reason}`)
  return r.text.replace(/\s+/g, ' ')
}
export const flat = (s: string) => s.replace(/\s+/g, ' ')
export const inOrder = (text: string, parts: string[]) => {
  let at = -1
  for (const p of parts) {
    const i = text.indexOf(flat(p), at + 1)
    expect(i, `"${p}" should come after the one before it`).toBeGreaterThan(at)
    at = i
  }
}
