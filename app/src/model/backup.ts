import type { Repo } from './repo'
import { BackupSchema } from './schemas'
import { SCHEMA_VERSION } from './types'

export async function exportBackup(repo: Repo): Promise<string> {
  const snap = await repo.meta.get('linkedin')
  const edits = await repo.meta.get('linkedinEdits')
  const answers = await repo.answers()
  return JSON.stringify({
    app: 'careeros',
    schema: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sources: await repo.sources.all(),
    records: await repo.records.all(),
    targets: await repo.targets.all(),
    fitReads: await repo.fitReads.all(),
    resumes: await repo.resumes.all(),
    direction: await repo.direction(),
    ...(snap ? { linkedin: snap } : {}),
    ...(edits ? { linkedinEdits: edits } : {}),
    ...(answers.length ? { eligibility: { answers } } : {})
  })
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

/** Whether a file is a backup this version can restore. Reads nothing that is stored. */
export function checkBackup(json: string): { ok: true } | Refused {
  const r = parseBackup(json)
  return r.ok ? { ok: true } : r
}

/**
 * Replaces everything with the backup: a wipe, then every write. There is no staging, so a failure partway leaves
 * partial data; running it again with the same file ends in exactly the backup's contents.
 */
export async function importBackup(
  repo: Repo,
  json: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ ok: true } | Refused> {
  const r = parseBackup(json)
  if (!r.ok) return r
  const d = r.data
  const extra = [d.direction, d.linkedin, d.linkedinEdits, d.eligibility].filter(Boolean).length
  const writes = d.sources.length + d.records.length + d.targets.length + d.fitReads.length + d.resumes.length + extra
  let wiped = 0
  await repo.wipe((done, total) => {
    wiped = total
    onProgress?.(done, total + writes)
  })
  let written = 0
  const step = async (put: Promise<void>) => {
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
  if (d.eligibility) await step(repo.meta.put('eligibility', d.eligibility))
  return { ok: true }
}
