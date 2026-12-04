import { loadInbox } from '../../ai/inbox'
import { localDay } from '../../domain/days'
import { onBreak } from '../../domain/pace'
import type { Repo } from '../../model/repo'
import { isBuiltInCoach } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { BUILT_IN } from '../coaches'
import { briefingNotice } from './copy'
import { openBriefings } from './open'

// A desktop notification for a new briefing (PRD v2.5 9.3, #540): only in the installed window, only once the person
// turned it on in Settings, one per briefing, none on a break, and none while they are looking at CareerOS. Items from
// their own chat never notify: they asked for those. The words say that a briefing arrived, never what is in it.

/** How often the installed window looks for a briefing a scheduled run wrote. */
const NOTIFY_EVERY = 5 * 60_000

const time = (iso: unknown) => (typeof iso === 'string' ? Date.parse(iso) || 0 : 0)
const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long' })
/** Only a built-in coach's shipped name: a name the person typed could say anything. */
const coachName = (id: string | undefined) => (id && isBuiltInCoach(id) ? BUILT_IN[id].name : null)
/** Whether the person is somewhere else: the window is hidden or another app has focus. */
const inBackground = () => document.visibilityState === 'hidden' || !document.hasFocus()

/**
 * Notifies for each briefing (scheduled or made on open, checked as Today shows it) newer than `prefs.notifySince`,
 * then moves that mark past them first, so no briefing is said twice. While the person is looking, or on a break,
 * the mark moves with no notification. Says how many it showed.
 */
export async function notifyBriefings(
  repo: Repo,
  rt: Runtime,
  now = new Date(),
  away = inBackground()
): Promise<number> {
  const prefs = await repo.prefs()
  if (!prefs.notify) return 0
  const since = time(prefs.notifySince)
  const raw = (await repo.inbox.all()) as { kind?: unknown; via?: unknown; at?: unknown }[]
  if (!raw.some((d) => d?.kind === 'briefing' && d.via !== 'chat' && time(d.at) > since)) return 0
  const fresh = (await loadInbox(repo, now)).items.filter(
    (i) => i.kind === 'briefing' && i.via !== 'chat' && !i.accepted && time(i.at) > since
  )
  const latest = Math.max(since, ...raw.map((d) => (d?.kind === 'briefing' ? time(d.at) : 0)))
  try {
    await repo.setPrefs({ notifySince: new Date(latest).toISOString() })
  } catch {
    return 0 // Never notify what can't be marked: it would come again.
  }
  if (!away || onBreak(prefs, localDay(now))) return 0
  let shown = 0
  for (const b of fresh) if (await rt.notifications.show(briefingNotice(weekday(b.at), coachName(b.coach)))) shown++
  return shown
}

/**
 * In the installed window: once briefings on open are made, and then every NOTIFY_EVERY, notifies new briefings.
 * Anywhere else it does nothing. Returns a stop.
 */
export function watchBriefings(repo: Repo, rt: Runtime, every = NOTIFY_EVERY): () => void {
  let timer: ReturnType<typeof setInterval> | undefined
  let stopped = false
  const tick = () => void notifyBriefings(repo, rt).catch(() => 0)
  void rt.notifications.available().then(
    (yes) => {
      if (!yes || stopped) return
      void openBriefings(repo, rt).then(tick)
      timer = setInterval(tick, every)
    },
    () => undefined
  )
  return () => {
    stopped = true
    clearInterval(timer)
  }
}
