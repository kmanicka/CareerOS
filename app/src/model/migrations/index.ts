import type { Repo } from '../repo'
import { BackupSchema } from '../schemas'
import { SCHEMA_VERSION, type SchemaDoc } from '../types'
import { seedActivity } from './activity'
import { cardsToDocs } from './cards'
import { tidyConversations } from './conversations'
import { plansToPaths } from './learning'
import { usPrivate } from './us'

/**
 * One change to the data format (docs/specs/model.md, "Schema and migrations"). Steps add and never destroy: a field
 * the previous version reads stays readable for one major version.
 */
export interface Step {
  /** Recorded in meta `schema` once the step has run; never reuse one. */
  id: string
  /** The schema version the data is in once this step, and every step before it with the same `to`, has run. */
  to: number
  /**
   * Pure and idempotent: the new document, or null when nothing changes. It runs over every document of the list
   * collections (see MIGRATED in migrate.ts), in the store and in a backup file's arrays. In a file, `conversations`
   * hold their messages; in the store they are heads, and their messages are pages in `messages`.
   */
  doc?(collection: string, stored: unknown): unknown
  /** Work across documents, and any change to meta documents. Runs after `doc`, on the store or a restored file. */
  after?(repo: Repo): Promise<void>
}

/** A backup file's JSON that parses as one this version can restore. */
function restorable(json: unknown): json is string {
  if (typeof json !== 'string') return false
  try {
    return BackupSchema.safeParse(JSON.parse(json)).success
  } catch {
    return false
  }
}

/**
 * The first 2.0 start before #281 kept a backup of 1.x data in meta `upgrade` (`{ at, backup }`), where a large
 * profile did not fit. It moves into `backups` with its own time, if it parses, and the meta copy goes. Running it
 * again after a stop between the two writes finds the same backup kept and does not keep it twice.
 */
async function moveUpgradeBackup(repo: Repo): Promise<void> {
  const old = await repo.meta.get<{ at?: unknown; backup?: unknown }>('upgrade')
  if (!old) return
  if (restorable(old.backup)) {
    const at = typeof old.at === 'string' ? old.at : undefined
    const kept = at !== undefined && (await repo.backups.list()).some((b) => b.at === at)
    if (!kept) await repo.backups.save(old.backup, at)
  }
  await repo.meta.remove('upgrade')
}

/** Every step, oldest first. The last step's `to` is SCHEMA_VERSION. */
export const STEPS: Step[] = [
  // Schema 2 changes no document: it starts the stored version, so the framework runs once before real steps need it.
  { id: '2-schema', to: 2 },
  { id: '2-upgrade-backup', to: 2, after: moveUpgradeBackup },
  // Records, sources, jobs, fit reads and resumes move into their buckets (repo.ts, splitFlat).
  { id: '2-shards', to: 2, after: (repo) => repo.splitFlat() },
  // Plan and draft cards held the plan or draft; each becomes its own document, and the card points at it (cards.ts).
  { id: '2-plans', to: 2, after: cardsToDocs('plans') },
  { id: '2-drafts', to: 2, after: cardsToDocs('drafts') },
  // Done so far reads the activity log: what is already true gets entries, so counts don't drop (activity.ts).
  { id: '2-activity-seed', to: 2, after: (repo) => seedActivity(repo) },
  // Schema 3 starts the stories and offers collections (#354, #358); no document changes.
  { id: '3-stories-offers', to: 3 },
  // Format 4 (2.5, PRD v2.5 11.2): the never-sent fields move into `private`, and everyone searches in the US (us.ts).
  // Offers gained only optional fields (#509), so they need no step.
  { id: '4-us-private', to: 4, after: usPrivate },
  // Conversations lose the where-* buttons, the deleted welcome answers and interviewers (conversations.ts).
  { id: '4-conversations', to: 4, after: tidyConversations },
  // Each learning plan becomes a learning path (learning.ts, PRD v2.5 8.1); the plan is kept.
  { id: '4-learning-paths', to: 4, after: plansToPaths }
]

/** The schema document for data that every step has run on. */
export const currentSchema = (history: SchemaDoc['history'] = [], steps: Step[] = STEPS): SchemaDoc => ({
  id: 'schema',
  version: SCHEMA_VERSION,
  steps: steps.map((s) => s.id),
  history
})
