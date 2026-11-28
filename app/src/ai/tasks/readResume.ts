import { z } from 'zod'
import { asData, keepSourced } from '../../honesty/checks'
import { cleanDates, gateDraft, keyOf } from '../../honesty/draftGate'
import { newId } from '../../model/ids'
import { RecSchema } from '../../model/schemas'
import type { Repo } from '../../model/repo'
import type { Achievement, DraftRec, Rec, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { AiError } from '../errors'
import { runTask, type Task } from '../task'
import { byteLength, MAX_SOURCE_BYTES } from '../size'
import { dropNulls } from '../json'

/** `fields` counts single details removed from records that were kept. */
export interface Digest {
  added: number
  dropped: number
  skipped: number
  fields: number
  /** What each left-out draft said, in a few words, so the person can add it by hand if it is true. */
  left: string[]
}

/** A draft in a few words: its name, title, school, label or text. */
function draftWords(d: DraftRec): string {
  const r = d as unknown as Record<string, unknown>
  const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string).trim() : '')
  const words =
    d.kind === 'position'
      ? [s('title'), s('organization')].filter(Boolean).join(', ')
      : s('name') || s('school') || s('label') || s('text') || s('url')
  return words.length > 160 ? `${words.slice(0, 159)}…` : words
}

// Built from the record schemas so the two cannot drift apart.
const draftOptions = RecSchema.options.map((option) => {
  const o = option as unknown as z.ZodObject<z.ZodRawShape>
  const quoted = o.omit({ id: true, updatedAt: true }).extend({ prov: z.object({ quote: z.string() }) })
  return option.shape.kind.value === 'achievement'
    ? quoted.omit({ positionId: true }).extend({ positionRef: z.number().int().min(0).optional() })
    : quoted
}) as unknown as [z.ZodObject<z.ZodRawShape>, ...z.ZodObject<z.ZodRawShape>[]]

export const AnswerSchema = z.preprocess(
  dropNulls,
  z.object({ records: z.array(z.discriminatedUnion('kind', draftOptions)) })
)

const RULES = [
  'Read the resume below and list what it states, as records. Extract only what is written; add nothing.',
  'Every record carries "prov.quote": the exact words it was read from, copied letter for letter from the resume. Never paraphrase a quote. A quote may span lines.',
  'Kinds and their fields (leave a field out when the resume does not state it):',
  '- person: name, headline, email, phone, location. At most one.',
  '- position: organization, title, start, end, location. Write dates as YYYY or YYYY-MM. Write end as "present" for a role that is current. Never guess a month or a year that is not written.',
  '- education: school, degree, field, end (YYYY or YYYY-MM).',
  '- credential: name, issuer, issued (YYYY or YYYY-MM).',
  "- skill: name only. Use the resume's own words. Never add a skill level.",
  '- link: label, url, only for links written in the resume. The url must be written in the resume.',
  '- achievement: text, numbers, positionRef. "text" is the bullet as written. "numbers" lists each figure exactly as the resume writes it (for example "$2.4M", "37%"); keep the person\'s numbers verbatim and never round or add one. "positionRef" is the place, counting from 0, of its position in the records list.',
  "Every field you fill must be written in its own quote: the name, organization, title, school, degree, issuer, the bullet with its figures and names, and the month and year of each date. For a role listed under an employer named above it, quote from the employer's name through the role's dates. A record whose quote does not hold its fields is left out.",
  'Answer with JSON only, in this shape: {"records":[{"kind":"skill","name":"SQL","prov":{"quote":"SQL"}}]}. No other text.'
].join('\n')

/** @internal test seam */
export const readResume: Task<{ source: Source }, { records: DraftRec[] }> = {
  name: 'readResume',
  tier: 'default',
  prompt: ({ source }) => `${RULES}\n\n${asData('resume', source.text)}`,
  schema: AnswerSchema as unknown as z.ZodType<{ records: DraftRec[] }>,
  check: cleanDrafts
}

/** Dates are checked against the quote (see cleanDates), and achievement figures not in the quote are left out of the numbers list. */
export function cleanDrafts(out: { records: DraftRec[] }): { records: DraftRec[] } {
  const records = out.records.map((d) => {
    const rec = { ...d } as Record<string, unknown>
    cleanDates(rec, d.prov.quote)
    if (d.kind === 'achievement') {
      const q = d.prov.quote.toLowerCase()
      rec.numbers = d.numbers.filter((n) => n.trim() !== '' && q.includes(n.trim().toLowerCase()))
    }
    return rec as unknown as DraftRec
  })
  return { records }
}

/**
 * Checks the size, saves the source, asks Claude to read it, keeps only records whose quote holds them,
 * and adds them as unreviewed. A source over 200,000 bytes, or whose prompt would not fit, is refused as too long
 * before anything is saved. Otherwise the source stays saved even when Claude cannot read it.
 */
export async function addSourceAndRead(
  repo: Repo,
  rt: Runtime,
  source: Source,
  task: Task<{ source: Source }, { records: DraftRec[] }> = readResume
): Promise<Digest> {
  if (byteLength(source.text) > MAX_SOURCE_BYTES) throw new AiError('too-long')
  let limit: number
  try {
    limit = await rt.ai.maxPromptBytes()
  } catch (e) {
    await repo.sources.put(source)
    throw e
  }
  if (byteLength(task.prompt({ source })) > limit) throw new AiError('too-long')
  await repo.sources.put(source)
  const out = await runTask(rt, task, { source })
  return applyDrafts(repo, source, out.records)
}

/**
 * Keeps only drafts whose quote is in the source text and whose fields that quote holds (see gateDraft), and adds them
 * as unreviewed, skipping records that are already saved or were rejected. The source must already be saved.
 * Every draft left out is counted in `dropped`; every detail removed from a kept draft is counted in `fields`.
 */
export async function applyDrafts(repo: Repo, source: Source, drafts: DraftRec[]): Promise<Digest> {
  const items = drafts.map((draft, index) => ({ draft, index, prov: draft.prov }))
  const sourced = keepSourced(items, source.text)
  const kept: typeof items = []
  const left = sourced.dropped.map((i) => draftWords(i.draft))
  let fields = 0
  for (const item of sourced.kept) {
    const removed: string[] = []
    const draft = gateDraft(item.draft, source, removed)
    if (draft) {
      kept.push({ ...item, draft })
      fields += removed.length
    } else left.push(draftWords(item.draft))
  }
  const dropped = left.length

  const existing = await repo.records.all()
  const state = new Map<string, boolean>() // key -> rejected?
  for (const r of existing) {
    const k = keyOf(r as unknown as { kind: Rec['kind'] } & Record<string, unknown>)
    state.set(k, (state.get(k) ?? true) && r.prov.review === 'rejected')
  }
  const idOf = new Map<string, string>() // key -> id of a record that is already saved
  for (const r of existing)
    if (r.prov.review !== 'rejected')
      idOf.set(keyOf(r as unknown as { kind: Rec['kind'] } & Record<string, unknown>), r.id)
  let hasPerson = existing.some((r) => r.kind === 'person' && r.prov.review !== 'rejected')

  const placed = new Map<number, { id: string; rejected: boolean }>() // answer index -> saved position
  const now = new Date().toISOString()
  const saved: Rec[] = []
  let skipped = 0

  const ordered = [
    ...kept.filter((i) => i.draft.kind !== 'achievement'),
    ...kept.filter((i) => i.draft.kind === 'achievement')
  ]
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
    const rec = {
      ...rest,
      id,
      updatedAt: now,
      prov: {
        sourceId: source.id,
        quote: draft.prov.quote.trim(),
        review: 'unreviewed' as const,
        ...(draft.prov.changed ? { changed: true } : {})
      }
    } as unknown as Rec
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
  return { added: saved.length, dropped, skipped, fields, left: left.filter((w) => w !== '') }
}
