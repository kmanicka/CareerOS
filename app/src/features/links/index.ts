import { readLink } from '../../ai/tasks/readLink'
import { addSourceAndRead, type Digest } from '../../ai/tasks/readResume'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { pageBody } from '../linkedin/folio/tree'
import { parseLinkedInUrl } from '../linkedin/importProfile'

export { AddLink } from './AddLink'

export const MIN_PAGE_CHARS = 200
export const MAX_PAGE_CHARS = 200_000
export const LINK_NEEDS_APP = 'Open CareerOS in the Claude desktop app to read links, or paste the page text here'
export const LINKEDIN_NEEDS_APP =
  'Open CareerOS in the Claude desktop app to import from LinkedIn. Or paste your profile text in the resume box above, or add the file from LinkedIn\'s "Save to PDF" menu.'
export const ONLY_HTTPS = 'Only links that start with https:// can be read.'
export const PAGE_TOO_SHORT = "We couldn't read text from this page. Paste the page text here instead."
export const PAGE_TOO_LONG = "That's too long to read in one go. Paste a shorter section."

export type LinkCheck =
  | { ok: true; url: string; host: string; linkedin: { vanity: string; url: string } | null }
  | { ok: false; text: string }

/** Only https links are read. A LinkedIn profile link is read as a profile, not as a page. */
export function checkLink(input: string): LinkCheck {
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return { ok: false, text: ONLY_HTTPS }
  }
  if (u.protocol !== 'https:') return { ok: false, text: ONLY_HTTPS }
  return { ok: true, url: u.href, host: u.hostname, linkedin: parseLinkedInUrl(u.href) }
}

export class PageTextError extends Error {
  constructor(public reason: 'short' | 'long') {
    super(reason === 'short' ? PAGE_TOO_SHORT : PAGE_TOO_LONG)
  }
}

/** Opens a page in the Claude app's browser and returns it as a link source. Nothing is saved yet. */
export async function readPageSource(rt: Runtime, url: string, host: string): Promise<Source> {
  const page = await rt.browser.readPage(url)
  return pageSource(pageBody(page.text), host, url)
}

/** A link source from page text: the host is its name. Throws PageTextError outside 200 to 200,000 characters. */
export function pageSource(text: string, name: string, url?: string): Source {
  if (text.length > MAX_PAGE_CHARS) throw new PageTextError('long')
  if (text.trim().length < MIN_PAGE_CHARS) throw new PageTextError('short')
  return { id: newId('src'), kind: 'link', name, ...(url ? { url } : {}), text, addedAt: new Date().toISOString() }
}

/** Saves a link source, asks Claude to read it, and keeps only records whose words are on the page. */
export function addLinkSource(repo: Repo, rt: Runtime, source: Source): Promise<Digest> {
  return addSourceAndRead(repo, rt, source, readLink)
}
