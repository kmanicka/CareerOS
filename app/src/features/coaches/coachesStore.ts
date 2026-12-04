import { createStore } from 'zustand/vanilla'
import type { Repo } from '../../model/repo'
import { CoachSchema } from '../../model/schemas'
import type { Coach } from '../../model/types'

/**
 * The stored coaches (PRD v2.5 6.4), read once a screen that shows coaches loads: built-in coaches the person edited
 * and their own. A document that doesn't fit the schema is left out, so a coach's words and tools are always ones the
 * editor could have saved.
 */
export const coachesStore = createStore<{ stored: Coach[] }>()(() => ({ stored: [] }))

export const storedCoaches = (): Coach[] => coachesStore.getState().stored

/** Reads the coaches again, and throws when the read fails (the Coaches page says so). */
export async function readCoaches(repo: Repo): Promise<Coach[]> {
  const all = await repo.coaches.all()
  const stored = all.filter((c) => CoachSchema.safeParse(c).success)
  coachesStore.setState({ stored })
  return stored
}

/** Reads the coaches again. If the read fails, the coaches read before stay, so a turn still has its coach. */
export async function loadCoaches(repo: Repo): Promise<void> {
  try {
    await readCoaches(repo)
  } catch {
    /* kept as they were */
  }
}
