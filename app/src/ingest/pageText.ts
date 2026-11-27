import type { Runtime } from '../runtime/types'
import { pageBody } from '../features/linkedin/folio/tree'

// Shared by the resume, link and posting readers: how much text is worth reading, and how a page becomes text.
export const MIN_CHARS = 200
export const MAX_CHARS = 200_000
export const PAGE_TOO_SHORT = "We couldn't read text from this page. Paste the page text here instead."
export const PAGE_TOO_LONG = "That's too long to read in one go. Paste a shorter section."

export class PageTextError extends Error {
  constructor(public reason: 'short' | 'long') {
    super(reason === 'short' ? PAGE_TOO_SHORT : PAGE_TOO_LONG)
  }
}

/** Throws PageTextError unless the text is 200 to 200,000 characters. */
export function checkPageLength(text: string): string {
  if (text.length > MAX_CHARS) throw new PageTextError('long')
  if (text.trim().length < MIN_CHARS) throw new PageTextError('short')
  return text
}

/** Opens a page in the Claude app's browser and returns its text, without the Title/URL header. Nothing is saved. */
export async function readPageText(rt: Runtime, url: string): Promise<string> {
  const page = await rt.browser.readPage(url)
  return pageBody(page.text)
}
