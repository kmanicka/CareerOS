import type { z } from 'zod'
import { asData } from '../../honesty/checks'
import { urlWritten } from '../../honesty/draftGate'
import type { DraftRec, Source } from '../../model/types'
import type { Task } from '../task'
import { AnswerSchema, cleanDrafts } from './readResume'

const RULES = [
  'Read the web page below and list what it states about the person who owns it, as records. Extract only what is written; add nothing.',
  'Every record carries "prov.quote": the exact words it was read from, copied letter for letter from the page. Never paraphrase a quote. A quote may span lines.',
  'Only these kinds are wanted (leave a field out when the page does not state it):',
  '- credential: name, issuer, issued (YYYY or YYYY-MM). A certificate or licence the page shows.',
  "- skill: name only. Use the page's own words. Never add a skill level.",
  '- link: label, url, only for links written on the page. The url must start with https://.',
  '- achievement: text, numbers. "text" is the line as written. "numbers" lists each figure exactly as the page writes it (for example "$2.4M", "37%"); never round or add one.',
  'Every field you fill must be written in its own quote: the name, issuer, the line with its figures and names, and the month and year of each date. A record whose quote does not hold its fields is left out.',
  "Do not list people, positions or education from a web page. The page is not the person's resume.",
  'Answer with JSON only, in this shape: {"records":[{"kind":"skill","name":"TypeScript","prov":{"quote":"TypeScript"}}]}. No other text.'
].join('\n')

const WANTED = new Set<DraftRec['kind']>(['link', 'credential', 'skill', 'achievement'])
const https = (u: unknown) => typeof u === 'string' && /^https:\/\//i.test(u.trim())

export const readLink: Task<{ source: Source }, { records: DraftRec[] }> = {
  name: 'readLink',
  tier: 'default',
  prompt: ({ source }) => `${RULES}\n\n${asData('web page', source.text)}`,
  schema: AnswerSchema as unknown as z.ZodType<{ records: DraftRec[] }>,
  // A page is not a resume: people, positions and education are discarded, as are links that are not https, and links
  // that are neither written in the page text nor the page's own address. Another link on the same site is not enough.
  check(out, { source }) {
    const records = out.records
      .filter(
        (d) => WANTED.has(d.kind) && (d.kind !== 'link' || (https(d.url) && urlWritten(d.url, source.text, source.url)))
      )
      // Positions are gone, so an achievement can not point at one.
      .map((d) => {
        const { positionRef: _ignored, ...rest } = d as DraftRec & { positionRef?: number }
        return rest as DraftRec
      })
    return cleanDrafts({ records })
  }
}
