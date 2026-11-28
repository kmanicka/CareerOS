import { MIN_CHARS } from '../ingest/pageText'

// Copy that more than one feature shows. Copy used by one feature is in that feature's copy.ts.
// Layers below features/ cannot import from here, so they keep their own words:
//   ai/errors.ts            what each Claude error code means for the person
//   ingest/pageText.ts      page text too short or too long
//   domain/profile.ts       no profile yet, job not found
//   domain/eligibility.ts   the notes on a must-have the person answered or still has to
//   domain/labels.ts        the name of each kind of record
//   export/resumeModel.ts   resume section titles, and why a line can't be sent
//   ui/                     a few defaults in generic components (Untitled, Not set)
// The app frame (nav.ts, Shell.tsx, App.tsx) has its own few words too, and the words in
// scripts/build-artifact.mjs are shown only if app.js never runs.
export const SAVE_FAILED = "That didn't save. Check your connection and try again."
export const LINK_FAILED = "We couldn't read that page. Check the link and try again, or paste the page text here."
export const LOAD_FAILED = "CareerOS couldn't load your saved data. Check your connection."
export const TOO_MANY_ITEMS = 'CareerOS has more saved items than it can show at once. Export a backup and tell us.'
/** Wherever the Claude app's browser cannot be used: under link fields, after a read that could not open, and in Settings. */
export const BROWSER_UNAVAILABLE =
  'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
export const POSTING_TOO_SHORT = `We couldn't read a posting from that. Paste the whole job posting: it needs at least ${MIN_CHARS} characters.`
/** While Claude reads a resume, a link or a posting. */
export const READING = 'Claude is reading. This can take a minute.'
/** While Claude writes resume lines or LinkedIn wording. */
export const WRITING = 'Claude is writing. This can take a minute.'
/** The buttons on LoadFailed and SaveError. */
export const TRY_AGAIN = 'Try again'
export const DISMISS = 'Dismiss'
/** A line or record in the person's own words for a fact ("your words", see honesty/bridge.ts). */
export const YOUR_WORDS = 'Your words'
/** How a record's review state reads, wherever a line or an edit lists what it rests on. */
export const REVIEW_WORDS = { confirmed: 'Confirmed', unreviewed: 'Not confirmed yet', rejected: 'Rejected' } as const
/** In a list of what a line or an edit rests on, for a record that has since been deleted. */
export const RECORD_GONE = 'A record that is no longer in your profile'
/** Progress while a LinkedIn profile is read, from the profile screen and the LinkedIn reader. */
export const READING_LINKEDIN = 'Reading your LinkedIn profile…'
