import type { Repo } from './repo'
import { BackupSchema } from './schemas'
import { SCHEMA_VERSION } from './types'

export async function exportBackup(repo: Repo): Promise<string> {
  return JSON.stringify({
    app: 'careeros',
    schema: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sources: await repo.sources.all(),
    records: await repo.records.all(),
    targets: await repo.targets.all(),
    fitReads: await repo.fitReads.all(),
    resumes: await repo.resumes.all(),
    direction: await repo.direction()
  })
}

export async function importBackup(
  repo: Repo,
  json: string
): Promise<{ ok: true } | { ok: false; reason: 'not-careeros' | 'newer-schema' | 'bad-json' }> {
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
  if (!parsed.success) return { ok: false, reason: 'bad-json' }
  const d = parsed.data
  await repo.wipe()
  for (const x of d.sources) await repo.sources.put(x)
  for (const x of d.records) await repo.records.put(x)
  for (const x of d.targets) await repo.targets.put(x)
  for (const x of d.fitReads) await repo.fitReads.put(x)
  for (const x of d.resumes) await repo.resumes.put(x)
  if (d.direction) await repo.setDirection(d.direction)
  return { ok: true }
}
