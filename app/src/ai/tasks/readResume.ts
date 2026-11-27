import { z } from 'zod'
import { asData, fieldIn, keepSourced, numbersIn, properTerms, wordsOf } from '../../honesty/checks'
import { newId } from '../../model/ids'
import { RecSchema } from '../../model/schemas'
import type { Repo } from '../../model/repo'
import type { Achievement, Rec, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { AiError } from '../errors'
import { runTask, type Task } from '../task'
import { byteLength, MAX_SOURCE_BYTES } from '../size'

/** A record as Claude proposes it: no ids, no source, no review, and a quote. */
type Draft<R> = R extends Rec
  ? Omit<R, 'id' | 'updatedAt' | 'prov' | 'positionId'> & { prov: { quote: string }; positionRef?: number }
  : never
export type DraftRec = Draft<Rec>
/** `fields` counts single details removed from records that were kept. */
export interface Digest {
  added: number
  dropped: number
  skipped: number
  fields: number
}

const DATE = /^(\d{4}(-(0[1-9]|1[0-2]))?)$/
const DATE_FIELDS = ['start', 'end', 'issued'] as const

// Built from the record schemas so the two cannot drift apart.
const draftOptions = RecSchema.options.map((option) => {
  const o = option as unknown as z.ZodObject<z.ZodRawShape>
  const quoted = o.omit({ id: true, updatedAt: true }).extend({ prov: z.object({ quote: z.string() }) })
  return option.shape.kind.value === 'achievement'
    ? quoted.omit({ positionId: true }).extend({ positionRef: z.number().int().min(0).optional() })
    : quoted
}) as unknown as [z.ZodObject<z.ZodRawShape>, ...z.ZodObject<z.ZodRawShape>[]]

// Models often write null for "not there". Treat it as absent.
export const dropNulls = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(dropNulls)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([, x]) => x !== null)
            .map(([k, x]) => [k, dropNulls(x)])
        )
      : v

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

export const readResume: Task<{ source: Source }, { records: DraftRec[] }> = {
  name: 'readResume',
  tier: 'default',
  prompt: ({ source }) => `${RULES}\n\n${asData('resume', source.text)}`,
  schema: AnswerSchema as unknown as z.ZodType<{ records: DraftRec[] }>,
  check: cleanDrafts
}

const MONTH_NAMES = [
  ['january', 'jan'],
  ['february', 'feb'],
  ['march', 'mar'],
  ['april', 'apr'],
  ['may'],
  ['june', 'jun'],
  ['july', 'jul'],
  ['august', 'aug'],
  ['september', 'sept', 'sep'],
  ['october', 'oct'],
  ['november', 'nov'],
  ['december', 'dec']
]
const PRESENT = /(?<![\p{L}\p{N}])(?:present|current|currently|now|to date)(?![\p{L}\p{N}])/iu

/** True when the quote names this month next to this year: "Mar 2021", "March, 2021", "03/2021", "2021-03". */
function monthNamed(quote: string, year: string, mm: string): boolean {
  const m = +mm
  const names = MONTH_NAMES[m - 1].join('|')
  const num = `0?${m}`
  return (
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})\\.?,?\\s*'?${year}(?!\\d)`, 'iu').test(quote) ||
    new RegExp(`(?<!\\d)${num}\\s*[/.-]\\s*${year}(?!\\d)`).test(quote) ||
    new RegExp(`(?<!\\d)${year}\\s*[/.-]\\s*${num}(?!\\d)`).test(quote)
  )
}

/**
 * A date has to be written as YYYY or YYYY-MM and its year has to be in the quote; a month the quote does not name
 * is cut back to the year; "present" needs a whole word for it (present, current, currently, now, to date). Otherwise the date is left out.
 */
function cleanDates(rec: Record<string, unknown>, quote: string): void {
  for (const f of DATE_FIELDS) {
    const v = rec[f]
    if (typeof v !== 'string') continue
    if (v === 'present') {
      if (!PRESENT.test(quote)) delete rec[f]
      continue
    }
    const m = DATE.exec(v)
    if (!m || !new RegExp(`(?<!\\d)${v.slice(0, 4)}(?!\\d)`).test(quote)) {
      delete rec[f]
      continue
    }
    if (m[3] && !monthNamed(quote, v.slice(0, 4), m[3])) rec[f] = v.slice(0, 4)
  }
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

const URLS = /https?:\/\/[^\s"'<>)\]]+/gi
/** A url as compared: lower case, no trailing punctuation or slash, no "www.". */
export const plainUrl = (u: string) =>
  u
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?]+$/, '')
    .replace(/^(https?:\/\/)www\./, '$1')
    .replace(/\/+$/, '')
const bareUrl = (u: string) =>
  plainUrl(u)
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')

/** True when a url is written in the text (with or without https:// and www.), or is the url of the page the text came from. */
export function urlWritten(url: string, text: string, pageUrl?: string): boolean {
  if (!url.trim()) return false
  const want = plainUrl(url)
  if (pageUrl && plainUrl(pageUrl) === want) return true
  if ((text.match(URLS) ?? []).some((u) => plainUrl(u) === want)) return true
  const bare = bareUrl(url)
  return text.split(/[\s|,;()<>"'\[\]]+/).some((tok) => tok !== '' && bareUrl(tok) === bare)
}

const digitsOf = (s: string) => s.replace(/\D/g, '')
const noCountry = (d: string) => (d.length === 11 && d[0] === '1' ? d.slice(1) : d)

/** A phone number is written in the text when its digits are, ignoring spacing, brackets and a leading country code 1. */
function phoneWritten(phone: string, text: string): boolean {
  if (fieldIn(phone, text)) return true
  const want = noCountry(digitsOf(phone))
  if (want.length < 7) return false
  return (text.match(/\+?\d[\d\s().\-]*\d/g) ?? []).some((run) => {
    const d = digitsOf(run)
    return d.includes(want) || noCountry(d).includes(want)
  })
}

const KEY_FIELDS: Record<Rec['kind'], { need: string[]; may: string[] }> = {
  person: { need: ['name'], may: [] },
  position: { need: ['organization', 'title'], may: [] },
  education: { need: ['school'], may: ['degree'] },
  credential: { need: ['name'], may: ['issuer'] },
  skill: { need: ['name'], may: [] },
  link: { need: [], may: [] },
  achievement: { need: [], may: [] }
}

/**
 * The record gate: a draft is kept only when its own quote holds its key fields (name, organization, title, school, degree,
 * issuer, skill name); an achievement's figures, proper terms and numbers list are all in its quote; and an email, phone
 * or url is written in the source (a url may also be the page's own). Dates are cleaned as in cleanDates.
 * A failing key field drops the draft; a failing optional field (degree, issuer, email, phone) is removed from it and its
 * name is added to `removed`. Returns the cleaned draft, or null when it must be dropped.
 */
export function gateDraft(
  draft: DraftRec,
  source: Pick<Source, 'text' | 'url'>,
  removed: string[] = []
): DraftRec | null {
  const rec = { ...draft } as Record<string, unknown>
  const quote = draft.prov.quote
  const str = (k: string) => (typeof rec[k] === 'string' ? (rec[k] as string) : undefined)
  const { need, may } = KEY_FIELDS[draft.kind]
  for (const k of need) {
    const v = str(k)
    if (v === undefined || !fieldIn(v, quote)) return null
  }
  for (const k of may) {
    const v = str(k)
    if (v === undefined) continue
    if (v.trim() === '') {
      delete rec[k]
      continue
    }
    if (!fieldIn(v, quote)) {
      delete rec[k]
      removed.push(k)
    }
  }
  for (const k of ['email', 'phone']) {
    const v = str(k)
    if (v === undefined) continue
    if (v.trim() === '') {
      delete rec[k]
      continue
    }
    if (!(k === 'phone' ? phoneWritten(v, source.text) : fieldIn(v, source.text))) {
      delete rec[k]
      removed.push(k)
    }
  }
  if (draft.kind === 'link' && !urlWritten(draft.url, source.text, source.url)) return null
  if (draft.kind === 'achievement') {
    const have = new Set(numbersIn(quote))
    const words = new Set(wordsOf(quote))
    if (!numbersIn(draft.text).every((n) => have.has(n))) return null
    if (!properTerms(draft.text).every((t) => words.has(t.toLowerCase()))) return null
    const numberOk = (n: string) =>
      fieldIn(n, quote) || (numbersIn(n).length > 0 && numbersIn(n).every((x) => have.has(x)))
    if (!draft.numbers.every(numberOk)) return null
  }
  cleanDates(rec, quote)
  return rec as unknown as DraftRec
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
  let dropped = sourced.dropped.length
  let fields = 0
  for (const item of sourced.kept) {
    const removed: string[] = []
    const draft = gateDraft(item.draft, source, removed)
    if (draft) {
      kept.push({ ...item, draft })
      fields += removed.length
    } else dropped++
  }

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
      prov: { sourceId: source.id, quote: draft.prov.quote.trim(), review: 'unreviewed' as const }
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
  return { added: saved.length, dropped, skipped, fields }
}
