import { MIN_CHARS } from '../ingest/pageText'

// Plain-words messages that more than one screen shows.
export const SAVE_FAILED = "That didn't save. Check your connection and try again."
export const LINK_FAILED = "We couldn't read that page. Check the link and try again, or paste the page text here."
export const LOAD_FAILED = "CareerOS couldn't load your saved data. Check your connection."
export const TOO_MANY_ITEMS = 'CareerOS has more saved items than it can show at once. Export a backup and tell us.'
/** Wherever the Claude app's browser cannot be used: under link fields, after a read that could not open, and in Settings. */
export const BROWSER_UNAVAILABLE =
  'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
export const POSTING_TOO_SHORT = `We couldn't read a posting from that. Paste the whole job posting: it needs at least ${MIN_CHARS} characters.`
