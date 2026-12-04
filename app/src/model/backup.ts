import type { z } from 'zod'
import { STEPS, currentSchema, type Step } from './migrations'
import type { Repo } from './repo'
import { MAX_INBOX } from '../runtime/limits'
import { BackupSchema, InboxItemSchema } from './schemas'
import { SCHEMA_VERSION, type Conversation, type Prefs, type SchemaDoc } from './types'

type Backup = z.infer<typeof BackupSchema>

const SETUP_ID = 'setup'

/** Everything that is stored, as a backup holds it, labelled with the schema the stored data is in. */
async function snapshot(repo: Repo, schema = SCHEMA_VERSION): Promise<Backup> {
  const snap = await repo.meta.get<Backup['linkedin']>('linkedin')
  const edits = await repo.meta.get<Backup['linkedinEdits']>('linkedinEdits')
  const setup = await repo.meta.get<{ dismissed?: unknown }>(SETUP_ID)
  const answers = await repo.answers()
  const conversations = []
  for (const head of await repo.chats.list()) {
    const conv = await repo.chats.get(head.id)
    if (conv) conversations.push(conv)
  }
  // A file keeps the notice period in its prefs, as before format 4; the store keeps it in `private`.
  const stored = await repo.meta.get<Backup['prefs']>('prefs')
  const { notice } = await repo.prefs()
  const prefs = stored && { ...stored, ...(notice ? { notice } : {}) }
  const contacts = await repo.contacts.all()
  const careerBreaks = await repo.careerBreaks.all()
  const keptPlans = await repo.keptPlans.all()
  const plans = await repo.plans.all()
  const drafts = await repo.drafts.all()
  const aliases = await repo.aliases.all()
  const activity = await repo.activity.days()
  const stories = await repo.stories.all()
  const offers = await repo.offers.all()
  const coaches = await repo.coaches.all()
  const interactions = await repo.interactions.all()
  const events = await repo.events.all()
  const learningPaths = await repo.learningPaths.all()
  const learnLog = await repo.learnLog.all()
  // Only items that fit go in a file (Claude wrote them outside the page); the claim check runs again on load.
  const inbox = (await repo.inbox.all())
    .flatMap((d) => {
      const r = InboxItemSchema.safeParse(d)
      return r.success ? [r.data] : []
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_INBOX)
  return {
    app: 'careeros',
    schema,
    exportedAt: new Date().toISOString(),
    sources: await repo.sources.all(),
    records: await repo.records.all(),
    targets: await repo.targets.all(),
    fitReads: await repo.fitReads.all(),
    resumes: await repo.resumes.all(),
    direction: await repo.direction(),
    ...(snap ? { linkedin: snap } : {}),
    ...(edits ? { linkedinEdits: edits } : {}),
    ...(answers.length ? { eligibility: { answers } } : {}),
    ...(setup?.dismissed === true ? { setup: { dismissed: true } } : {}),
    ...(conversations.length ? { conversations } : {}),
    ...(prefs ? { prefs } : {}),
    ...(contacts.length ? { contacts } : {}),
    ...(careerBreaks.length ? { careerBreaks } : {}),
    ...(keptPlans.length ? { keptPlans } : {}),
    ...(plans.length ? { plans } : {}),
    ...(drafts.length ? { drafts } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(activity.length ? { activity } : {}),
    ...(stories.length ? { stories } : {}),
    ...(offers.length ? { offers } : {}),
    ...(coaches.length ? { coaches } : {}),
    ...(interactions.length ? { interactions } : {}),
    ...(events.length ? { events } : {}),
    ...(learningPaths.length ? { learningPaths } : {}),
    ...(learnLog.length ? { learnLog } : {}),
    ...(inbox.length ? { inbox } : {})
  }
}

/** `schema` is the version the stored data is in: older only for the backup taken before a migration (migrate.ts). */
export async function exportBackup(repo: Repo, schema = SCHEMA_VERSION): Promise<string> {
  return JSON.stringify(await snapshot(repo, schema))
}

/** The arrays of a backup file that a step's `doc` runs over, by the collection name it sees. */
const FILE_COLLECTIONS = [
  'sources',
  'records',
  'targets',
  'fitReads',
  'resumes',
  'contacts',
  'careerBreaks',
  'plans',
  'drafts',
  'aliases',
  'conversations',
  'keptPlans',
  'activity',
  'stories',
  'offers',
  'coaches',
  'interactions',
  'events',
  'learningPaths',
  'learnLog',
  'inbox'
] as const

/** The steps an older file still needs. */
const stepsFor = (d: Backup): Step[] => STEPS.filter((s) => s.to > d.schema)

/**
 * Runs each step's `doc` over each array of an older file, in memory, and checks the result again. It runs
 * the same steps as the store (migrate.ts); their `after` runs once the file is restored.
 */
function migrateFile(d: Backup): Backup | null {
  let out: Record<string, unknown> = { ...d }
  for (const step of stepsFor(d)) {
    if (!step.doc) continue
    for (const name of FILE_COLLECTIONS) {
      const docs = out[name] as unknown[] | undefined
      if (docs) out = { ...out, [name]: docs.map((x) => step.doc?.(name, x) ?? x) }
    }
  }
  const parsed = BackupSchema.safeParse({ ...out, schema: SCHEMA_VERSION })
  return parsed.success ? parsed.data : null
}

type Refused = { ok: false; reason: 'not-careeros' | 'newer-schema' | 'bad-json' }

function parseBackup(json: string): { ok: true; data: ReturnType<typeof BackupSchema.parse> } | Refused {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, reason: 'bad-json' }
  }
  if (typeof raw !== 'object' || raw === null || (raw as { app?: unknown }).app !== 'careeros') {
    return { ok: false, reason: 'not-careeros' }
  }
  const schema = (raw as { schema?: unknown }).schema
  if (typeof schema === 'number' && schema > SCHEMA_VERSION) return { ok: false, reason: 'newer-schema' }
  const parsed = BackupSchema.safeParse(raw)
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, reason: 'bad-json' }
}

/** A file checked and brought to SCHEMA_VERSION, with the steps it still needs `after` for. */
function readBackup(json: string): { ok: true; data: Backup; steps: Step[] } | Refused {
  const r = parseBackup(json)
  if (!r.ok) return r
  const steps = stepsFor(r.data)
  const data = steps.length ? migrateFile(r.data) : r.data
  return data ? { ok: true, data, steps } : { ok: false, reason: 'bad-json' }
}

/** Whether a file is a backup this version can restore. Reads nothing that is stored. */
export function checkBackup(json: string): { ok: true } | Refused {
  const r = readBackup(json)
  return r.ok ? { ok: true } : r
}

/**
 * A restore that did not finish. `undone` is true when what was here before was put back, so nothing changed; false
 * when putting it back failed too, so what is here is partial (restoring the same file again ends in exactly the backup).
 */
export class RestoreError extends Error {
  constructor(public undone: boolean) {
    super(undone ? 'restore-undone' : 'restore-partial')
  }
}

/**
 * A wipe that keeps the backups in the account, then every write of `d`, then its schema document (none: leave none).
 */
async function replaceWith(
  repo: Repo,
  d: Backup,
  schema: SchemaDoc | null,
  onProgress?: (done: number, total: number) => void,
  beforePrivate = false
): Promise<void> {
  const extra = [d.direction, d.linkedin, d.linkedinEdits, d.eligibility, d.setup, d.prefs].filter(Boolean).length
  const conversations = d.conversations ?? []
  const contacts = d.contacts ?? []
  const careerBreaks = d.careerBreaks ?? []
  const keptPlans = d.keptPlans ?? []
  const plans = d.plans ?? []
  const drafts = d.drafts ?? []
  const aliases = d.aliases ?? []
  const activity = d.activity ?? []
  const stories = d.stories ?? []
  const offers = d.offers ?? []
  const coaches = d.coaches ?? []
  const interactions = d.interactions ?? []
  const events = d.events ?? []
  const learningPaths = d.learningPaths ?? []
  const learnLog = d.learnLog ?? []
  const inbox = d.inbox ?? []
  const writes =
    d.sources.length +
    d.records.length +
    d.targets.length +
    d.fitReads.length +
    d.resumes.length +
    conversations.length +
    contacts.length +
    careerBreaks.length +
    keptPlans.length +
    plans.length +
    drafts.length +
    aliases.length +
    activity.length +
    stories.length +
    offers.length +
    coaches.length +
    interactions.length +
    events.length +
    learningPaths.length +
    learnLog.length +
    inbox.length +
    extra
  let wiped = 0
  await repo.wipe(
    (done, total) => {
      wiped = total
      onProgress?.(done, total + writes)
    },
    { keepBackups: true }
  )
  let written = 0
  const step = async (put: Promise<unknown>) => {
    await put
    onProgress?.(wiped + ++written, wiped + writes)
  }
  for (const x of d.sources) await step(repo.sources.put(x))
  for (const x of d.records) await step(repo.records.put(x))
  for (const x of d.targets) await step(repo.targets.put(x))
  for (const x of d.fitReads) await step(repo.fitReads.put(x))
  for (const x of d.resumes) await step(repo.resumes.put(x))
  if (d.direction) await step(repo.setDirection(d.direction))
  if (d.linkedin) await step(repo.meta.put('linkedin', d.linkedin))
  if (d.linkedinEdits) await step(repo.meta.put('linkedinEdits', d.linkedinEdits))
  // A file from before format 4 puts its answers where that version kept them, so step `4-us-private` moves them and
  // fixes those about another country, as it does in the store.
  if (d.eligibility) {
    const { answers } = d.eligibility
    await step(
      beforePrivate
        ? repo.meta.put('eligibility', d.eligibility)
        : (async () => {
            for (const a of answers) await repo.setAnswer(a)
          })()
    )
  }
  if (d.setup) await step(repo.meta.put(SETUP_ID, { id: SETUP_ID, dismissed: d.setup.dismissed }))
  for (const c of contacts) await step(repo.contacts.put(c))
  for (const b of careerBreaks) await step(repo.careerBreaks.put(b))
  // Plans and drafts before the conversations whose cards point at them. An older file's cards may still hold their
  // plan or draft (OldCardSchema): steps 2-plans and 2-drafts rewrite them once the file is restored.
  for (const p of plans) await step(repo.plans.put(p))
  for (const x of drafts) await step(repo.drafts.put(x))
  for (const a of aliases) await step(repo.aliases.put(a))
  for (const a of activity) await step(repo.activity.restoreDay(a))
  for (const x of stories) await step(repo.stories.put(x))
  for (const x of offers) await step(repo.offers.put(x))
  for (const x of coaches) await step(repo.coaches.put(x))
  for (const x of interactions) await step(repo.interactions.put(x))
  for (const x of events) await step(repo.events.put(x))
  for (const x of learningPaths) await step(repo.learningPaths.put(x))
  for (const x of learnLog) await step(repo.learnLog.put(x))
  for (const x of inbox) await step(repo.inbox.put(x))
  for (const c of conversations) await step(repo.chats.save(c as Conversation))
  for (const k of keptPlans) await step(repo.keptPlans.put(k as Conversation))
  // Kept as stored, with an older answer to "Where are you searching?" (#505) for the format 4 migration (#510).
  if (d.prefs) await step(repo.setPrefs(d.prefs as Prefs))
  if (schema) await repo.meta.put('schema', schema)
}

/**
 * Replaces everything with the backup: a wipe (which keeps the backups in the account), then every write. An older
 * file is migrated in memory first, with the same steps as the store, and the store is marked current (meta `schema`).
 * What is here is read first; if a write fails, it is put back and RestoreError(true) is thrown, so nothing changed.
 * If putting it back fails too, RestoreError(false): what is here is partial, and running it again with the same file
 * ends in exactly the backup's contents.
 */
export async function importBackup(
  repo: Repo,
  json: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ ok: true } | Refused> {
  const r = readBackup(json)
  if (!r.ok) return r
  let before: Backup
  let schemaBefore: SchemaDoc | null
  try {
    schemaBefore = await repo.meta.get<SchemaDoc>('schema')
    before = await snapshot(repo)
  } catch {
    throw new RestoreError(true)
  }
  try {
    await replaceWith(
      repo,
      r.data,
      null,
      onProgress,
      r.steps.some((s) => s.id === '4-us-private')
    )
    for (const step of r.steps) await step.after?.(repo)
    const at = new Date().toISOString()
    await repo.meta.put('schema', currentSchema(r.steps.map((s) => ({ step: s.id, at }))))
  } catch {
    try {
      await replaceWith(repo, before, schemaBefore)
    } catch {
      throw new RestoreError(false)
    }
    throw new RestoreError(true)
  }
  return { ok: true }
}
