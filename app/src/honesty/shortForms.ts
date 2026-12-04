// Short forms people write for their own credentials (#457): "PMP" is "Project Management Professional". A record
// that has one counts as having the other, so a true sentence in the other form passes. Only forms with one meaning in
// a career are listed. 2.5 is for US tech (#506): the clinical, military and other non-tech forms are gone.
const PAIRS: [string, string][] = [
  ['PMP', 'project management professional'],
  ['MBA', 'master of business administration']
]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const word = (w: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, flags)
const RULES = PAIRS.map(([short, long]) => ({ short, long, s: word(short, 'u'), l: word(long, 'iu') }))

/** The other forms of any short form or long form in `text`, to add beside it: none when it has neither. */
export function otherForms(text: string): string[] {
  const out = new Set<string>()
  for (const r of RULES) {
    if (r.s.test(text)) out.add(r.long)
    if (r.l.test(text)) out.add(r.short)
  }
  return [...out]
}
