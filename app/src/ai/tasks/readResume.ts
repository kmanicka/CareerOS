import { z } from 'zod'
import { asData, keepSourced } from '../../honesty/checks'
import { newId } from '../../model/ids'
import { RecSchema } from '../../model/schemas'
import type { Repo } from '../../model/repo'
import type { Achievement, Rec, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { AiError } from '../errors'
import { runTask, type Task } from '../task'

/** A record as Claude proposes it: no ids, no source, no review, and a quote. */
type Draft<R> = R extends Rec
  ? Omit<R, 'id' | 'updatedAt' | 'prov' | 'positionId'> & { prov: { quote: string }; positionRef?: number }
  : never
export type DraftRec = Draft<Rec>
export interface Digest { added: number; dropped: number; skipped: number }

const DATE = /^(\d{4}(-(0[1-9]|1[0-2]))?)$/
const DATE_FIELDS = ['start', 'end', 'issued'] as const

// Built from the record schemas so the two cannot drift apart.
const draftOptions = RecSchema.options.map((option) => {
  const o = option as unknown as z.ZodObject<z.ZodRawShape>
  const quoted = o.omit({ id: true, updatedAt: true }).extend({ prov: z.object({ quote: z.string() }) })
  return (option.shape.kind.value === 'achievement'
    ? quoted.omit({ positionId: true }).extend({ positionRef: z.number().int().min(0).optional() })
    : quoted)
}) as unknown as [z.ZodObject<z.ZodRawShape>, ...z.ZodObject<z.ZodRawShape>[]]

// Models often write null for "not there". Treat it as absent.
export const dropNulls = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(dropNulls)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, dropNulls(x)]))
      : v

export const AnswerSchema = z.preprocess(dropNulls, z.object({ records: z.array(z.discriminatedUnion('kind', draftOptions)) }))

const RULES = [
  'Read the resume below and list what it states, as records. Extract only what is written; add nothing.',
  'Every record carries "prov.quote": the exact words it was read from, copied letter for letter from the resume. Never paraphrase a quote. A quote may span lines.',
  'Kinds and their fields (leave a field out when the resume does not state it):',
  '- person: name, headline, email, phone, location. At most one.',
  '- position: organization, title, start, end, location. Write dates as YYYY or YYYY-MM. Write end as "present" for a role that is current. Never guess a month or a year that is not written.',
  '- education: school, degree, field, end (YYYY or YYYY-MM).',
  '- credential: name, issuer, issued (YYYY or YYYY-MM).',
  '- skill: name only. Use the resume\'s own words. Never add a skill level.',
  '- link: label, url, only for links written in the resume.',
  '- achievement: text, numbers, positionRef. "text" is the bullet as written. "numbers" lists each figure exactly as the resume writes it (for example "$2.4M", "37%"); keep the person\'s numbers verbatim and never round or add one. "positionRef" is the place, counting from 0, of its position in the records list.',
  'Answer with JSON only, in this shape: {"records":[{"kind":"skill","name":"SQL","prov":{"quote":"SQL"}}]}. No other text.'
].join('\n')

export const readResume: Task<{ source: Source }, { records: DraftRec[] }> = {
  name: 'readResume',
  tier: 'default',
  prompt: ({ source }) => `${RULES}\n\n${asData('resume', source.text)}`,
  schema: AnswerSchema as unknown as z.ZodType<{ records: DraftRec[] }>,
  check: cleanDrafts
}

/** A date has to be written as YYYY or YYYY-MM and its year has to be in the quote. Otherwise it is left out. */
export function cleanDrafts(out: { records: DraftRec[] }): { records: DraftRec[] } {
  const records = out.records.map((d) => {
    const rec = { ...d } as Record<string, unknown>
    const quote = d.prov.quote.toLowerCase()
    for (const f of DATE_FIELDS) {
      const v = rec[f]
      if (typeof v !== 'string') continue
      const ok = v === 'present' ? /present|current|now/.test(quote) : DATE.test(v) && quote.includes(v.slice(0, 4))
      if (!ok) delete rec[f]
    }
    if (d.kind === 'achievement') {
      const q = d.prov.quote.toLowerCase()
      rec.numbers = d.numbers.filter((n) => n.trim() !== '' && q.includes(n.trim().toLowerCase()))
    }
    return rec as unknown as DraftRec
  })
  return { records }
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()

/** The words that make two records the same record. */
export function keyOf(r: { kind: Rec['kind'] } & Record<string, unknown>): string {
  const g = (k: string) => norm(r[k] as string | undefined)
  const parts: Record<Rec['kind'], string[]> = {
    person: [g('name')],
    position: [g('organization'), g('title'), g('start')],
    education: [g('school'), g('degree')],
    credential: [g('name'), g('issuer')],
    skill: [g('name')],
    link: [g('url')],
    achievement: [g('text')]
  }
  return `${r.kind}|${parts[r.kind].join('|')}`
}

/**
 * Saves the source, asks Claude to read it, keeps only records whose quote is in the source,
 * and adds them as unreviewed. A source stays saved even when Claude cannot read it.
 */
export async function addSourceAndRead(
  repo: Repo,
  rt: Runtime,
  source: Source,
  task: Task<{ source: Source }, { records: DraftRec[] }> = readResume
): Promise<Digest> {
  await repo.sources.put(source)
  if (task.prompt({ source }).length > (await rt.ai.maxPromptBytes())) throw new AiError('too-long')
  const out = await runTask(rt, task, { source })
  return applyDrafts(repo, source, out.records)
}

/**
 * Keeps only drafts whose quote is in the source text and adds them as unreviewed, skipping
 * records that are already saved or were rejected. The source must already be saved.
 */
export async function applyDrafts(repo: Repo, source: Source, drafts: DraftRec[]): Promise<Digest> {
  const items = drafts.map((draft, index) => ({ draft, index, prov: draft.prov }))
  const { kept, dropped } = keepSourced(items, source.text)

  const existing = await repo.records.all()
  const state = new Map<string, boolean>() // key -> rejected?
  for (const r of existing) {
    const k = keyOf(r as unknown as { kind: Rec['kind'] } & Record<string, unknown>)
    state.set(k, (state.get(k) ?? true) && r.prov.review === 'rejected')
  }
  const idOf = new Map<string, string>() // key -> id of a record that is already saved
  for (const r of existing) if (r.prov.review !== 'rejected') idOf.set(keyOf(r as unknown as { kind: Rec['kind'] } & Record<string, unknown>), r.id)
  let hasPerson = existing.some((r) => r.kind === 'person' && r.prov.review !== 'rejected')

  const placed = new Map<number, { id: string; rejected: boolean }>() // answer index -> saved position
  const now = new Date().toISOString()
  const saved: Rec[] = []
  let skipped = 0

  const ordered = [...kept.filter((i) => i.draft.kind !== 'achievement'), ...kept.filter((i) => i.draft.kind === 'achievement')]
  for (const { draft, index } of ordered) {
    const key = keyOf(draft as unknown as { kind: Rec['kind'] } & Record<string, unknown>)
    const seen = state.has(key)
    const rejected = seen && state.get(key) === true
    if (draft.kind === 'position' && seen) placed.set(index, { id: idOf.get(key) ?? '', rejected })
    if (seen || (draft.kind === 'person' && hasPerson)) {
      skipped++
      continue
    }
    const { positionRef, ...rest } = draft as DraftRec & { positionRef?: number }
    const id = newId('rec')
    const rec = { ...rest, id, updatedAt: now, prov: { sourceId: source.id, quote: draft.prov.quote.trim(), review: 'unreviewed' as const } } as unknown as Rec
    if (draft.kind === 'achievement') {
      const p = positionRef === undefined ? undefined : placed.get(positionRef)
      if (p?.rejected) {
        skipped++
        continue
      }
      if (p?.id) (rec as Achievement).positionId = p.id
    }
    if (draft.kind === 'person') hasPerson = true
    if (draft.kind === 'position') placed.set(index, { id, rejected: false })
    state.set(key, false)
    idOf.set(key, id)
    saved.push(rec)
  }
  for (const rec of saved) await repo.records.put(rec)
  return { added: saved.length, dropped: dropped.length, skipped }
}
