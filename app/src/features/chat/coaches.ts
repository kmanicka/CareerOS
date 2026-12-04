import type { Coach, CoachId } from '../../model/types'
import { LEADS, coachesWith, storedCoaches } from '../coaches'

/**
 * A coach as the chat shows it, from its record (PRD v2.5 6.4). Its colour comes from `data-coach="<id>"`
 * (ui/coach.css).
 */
export interface CoachDef {
  id: CoachId
  /** A role name, never a person's name. */
  name: string
  initial: string
  /** What it helps with, in a few words, under its name in the picker. */
  scope: string
  /** What it leads and hands over, for the info panel. */
  leads: string[]
  /** Its first line in a conversation. */
  hello: string
  /** Up to three things to ask, sent as the person's own words, in an empty conversation with this coach (#352). */
  starters: string[]
  enabled: boolean
}

const viewOf = (c: Coach): CoachDef => ({
  id: c.id,
  name: c.name,
  initial: c.name.charAt(0).toUpperCase(),
  scope: c.purpose,
  leads: LEADS[c.id as keyof typeof LEADS] ?? [c.purpose],
  hello: c.hello ?? c.purpose,
  starters: c.starters ?? [],
  enabled: c.enabled
})

/** Every coach, in the order the picker lists them: the built-in ones, then the person's own (coaches.md). */
const all = (): CoachDef[] => coachesWith(storedCoaches()).map(viewOf)

/** The coaches every surface lists, in order. */
export const enabledCoaches = (): CoachDef[] => all().filter((c) => c.enabled)

const DEFAULT_COACH: CoachId = 'career'

/** A coach by its id; one whose coach is gone shows as the Career coach. */
export const coachOf = (id: CoachId): CoachDef => {
  const list = all()
  return list.find((c) => c.id === id) ?? list[0]
}

/** A coach id read from an address, or the default. Only coaches that are enabled can start a conversation. */
export function coachFrom(id: string | undefined): CoachId {
  const c = all().find((x) => x.id === id)
  return c && c.enabled ? c.id : DEFAULT_COACH
}

/**
 * After a job's interview prep (#477), the hand-over to the Networking coach to find someone who knows how they
 * interview: when that coach is on and isn't the one talking.
 */
export const prepHandsOverTo = (from: CoachId): CoachId | null =>
  from !== 'networking' && enabledCoaches().some((c) => c.id === 'networking') ? 'networking' : null
