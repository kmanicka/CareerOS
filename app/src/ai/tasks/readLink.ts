import type { z } from 'zod'
import { asData } from '../../honesty/checks'
import type { Source } from '../../model/types'
import type { Task } from '../task'
import { AnswerSchema, cleanDrafts, type DraftRec } from './readResume'

const RULES = [
  'Read the web page below and list what it states about the person who owns it, as records. Extract only what is written; add nothing.',
  'Every record carries "prov.quote": the exact words it was read from, copied letter for letter from the page. Never paraphrase a quote. A quote may span lines.',
  'Only these kinds are wanted (leave a field out when the page does not state it):',
  '- credential: name, issuer, issued (YYYY or YYYY-MM). A certificate or licence the page shows.',
  '- skill: name only. Use the page\'s own words. Never add a skill level.',
  '- link: label, url, only for links written on the page. The url must start with https://.',
  '- achievement: text, numbers. "text" is the line as written. "numbers" lists each figure exactly as the page writes it (for example "$2.4M", "37%"); never round or add one.',
  'Do not list people, positions or education from a web page. The page is not the person\'s resume.',
  'Answer with JSON only, in this shape: {"records":[{"kind":"skill","name":"TypeScript","prov":{"quote":"TypeScript"}}]}. No other text.'
].join('\n')

const WANTED = new Set<DraftRec['kind']>(['link', 'credential', 'skill', 'achievement'])
const https = (u: unknown) => typeof u === 'string' && /^https:\/\//i.test(u.trim())

const bare = (h: string) => h.toLowerCase().replace(/^www\./, '')
const plain = (u: string) =>
  u.trim().toLowerCase().replace(/[.,;:!?]+$/, '').replace(/^(https?:\/\/)www\./, '$1').replace(/\/+$/, '')
const URLS = /https?:\/\/[^\s"'<>)\]]+/gi

/** A link belongs to the page when its url is written in the page text, or it is on the same host as the page. */
function onPage(url: string, source: Source): boolean {
  let host: string
  try {
    host = new URL(url.trim()).hostname
  } catch {
    return false
  }
  const want = plain(url)
  if ((source.text.match(URLS) ?? []).some((u) => plain(u) === want)) return true
  try {
    return !!source.url && bare(new URL(source.url).hostname) === bare(host)
  } catch {
    return false
  }
}

export const readLink: Task<{ source: Source }, { records: DraftRec[] }> = {
  name: 'readLink',
  tier: 'default',
  prompt: ({ source }) => `${RULES}\n\n${asData('web page', source.text)}`,
  schema: AnswerSchema as unknown as z.ZodType<{ records: DraftRec[] }>,
  // A page is not a resume: people, positions and education are discarded, as are links that are not https or that do not belong to the page.
  check(out, { source }) {
    const records = out.records
      .filter((d) => WANTED.has(d.kind) && (d.kind !== 'link' || (https(d.url) && onPage(d.url, source))))
      // Positions are gone, so an achievement can not point at one.
      .map((d) => {
        const { positionRef: _ignored, ...rest } = d as DraftRec & { positionRef?: number }
        return rest as DraftRec
      })
    return cleanDrafts({ records })
  }
}
