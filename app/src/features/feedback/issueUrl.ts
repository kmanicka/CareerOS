export type FeedbackKind = 'idea' | 'problem' | 'praise'
export type FeedbackWhere = 'artifact' | 'installed' | 'local'
export interface IssueInput {
  kind: FeedbackKind
  text: string
  version: string
  where: FeedbackWhere
}

/** The kind in words. It is also the first line of the issue, because GitHub drops the labels for most people. */
export const KIND_LABELS: Record<FeedbackKind, string> = {
  idea: 'An idea',
  problem: 'Something went wrong',
  praise: 'Something worked well'
}

export const ISSUE_BASE = 'https://github.com/kmanicka/CareerOS/issues/new'
export const MAX_NOTE = 4000
export const MAX_URL = 8000
export const TITLE_CHARS = 60

const chars = (s: string) => Array.from(s) // whole characters, so a cut never splits an emoji

function make(input: IssueInput, note: string): string {
  const title = (() => {
    const flat = note.replace(/\s+/g, ' ').trim()
    const c = chars(flat)
    return c.length > TITLE_CHARS ? c.slice(0, TITLE_CHARS).join('').trimEnd() + '…' : flat
  })()
  const u = new URL(ISSUE_BASE)
  u.searchParams.set('labels', input.kind)
  u.searchParams.set('title', title)
  u.searchParams.set(
    'body',
    `Kind: ${KIND_LABELS[input.kind]}\n\n${note}\n\n---\nCareerOS ${input.version} · ${input.where}`
  )
  return u.href
}

/** The address, and whether the note had to be cut to fit. Only the note, the kind, the version and the place go in. */
export function buildIssue(input: IssueInput): { url: string; cut: boolean } {
  const all = chars(input.text)
  let n = Math.min(all.length, MAX_NOTE)
  const fits = (k: number) => make(input, all.slice(0, k).join('')).length < MAX_URL
  if (!fits(n)) {
    let lo = 0
    let hi = n
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (fits(mid)) lo = mid
      else hi = mid - 1
    }
    n = lo
  }
  return { url: make(input, all.slice(0, n).join('')), cut: n < all.length }
}

export const issueUrl = (input: IssueInput): string => buildIssue(input).url
