// What CareerOS keeps and sends (PRD 10 privacyFacts), as fixed keys. The words for each are the feature's copy, which
// says the same as PRIVACY.md. Nothing here reads the person's data.

/** What is stored in the person's own Claude account. */
const STORED = [
  'sources',
  'facts',
  'jobs',
  'fit-reads',
  'answers',
  'resumes',
  'linkedin',
  'conversations',
  'plans',
  'drafts',
  'contacts',
  'network-log',
  'events',
  'career-breaks',
  'stories',
  'offers',
  'coaches',
  'learning',
  'inbox',
  'activity'
] as const
/** What is sent to Claude to be read or written. */
const SENT_TO_CLAUDE = [
  'sources',
  'facts',
  'jobs',
  'fit-reads',
  'resumes',
  'linkedin',
  'conversations',
  'coaches'
] as const
/**
 * What is never sent to Claude: the `private` collection (PRD v2.5 10.3) and a crisis message. In the person's own Claude
 * chat, the skill's instructions keep `private` out, not code (PRIVACY.md).
 */
const NEVER_SENT = [
  'answers',
  'notice-period',
  'contact-notes',
  'network-log-notes',
  'career-break-reasons',
  'crisis-messages'
] as const

export interface PrivacyFacts {
  stored: string[]
  sentToClaude: string[]
  neverSent: string[]
  /** Where the person deletes it all. */
  deleteFrom: 'settings'
}

export const privacyFacts = (): PrivacyFacts => ({
  stored: [...STORED],
  sentToClaude: [...SENT_TO_CLAUDE],
  neverSent: [...NEVER_SENT],
  deleteFrom: 'settings'
})
