// A desktop notification for a new briefing (#540, PRD v2.5 9.3): only once turned on, one per briefing, none while
// the person is looking, none on a break, none for their own chat, and the words never say what the briefing does.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Coach, InboxItem } from '../../model/types'
import type { NotifyState } from '../../runtime/types'
import { fakeRuntime, seededRepo } from '../../test/builders'
import { briefingNotice } from './copy'
import { notifyBriefings, watchBriefings } from './notify'

// Friday, Dec 4, 2026, 10:00 local. Turned on Monday morning, before the Monday 9:00 run wrote its briefing.
const NOW = new Date(2026, 11, 4, 10)
const ON = new Date(2026, 10, 30, 8).toISOString()
const briefing = (id: string, at: Date, o: Partial<InboxItem> = {}): InboxItem =>
  ({
    id,
    at: at.toISOString(),
    via: 'schedule',
    coach: 'networking',
    kind: 'briefing',
    due: [],
    next: [],
    found: [],
    ...o
  }) as InboxItem
const MONDAY = briefing('b-mon', new Date(2026, 10, 30, 9, 4))

async function setUp(o: { prefs?: object; items?: InboxItem[]; state?: NotifyState; coaches?: Coach[] } = {}) {
  const rt = fakeRuntime()
  const shown: string[] = []
  rt.notifications = {
    available: async () => true,
    state: async () => o.state ?? 'granted',
    ask: async () => o.state ?? 'granted',
    show: async (body) => {
      if ((o.state ?? 'granted') !== 'granted') return false
      shown.push(body)
      return true
    }
  }
  const repo = await seededRepo(rt, {})
  for (const c of o.coaches ?? []) await repo.coaches.put(c)
  await repo.setPrefs({ notify: true, notifySince: ON, ...o.prefs })
  for (const i of o.items ?? []) await repo.inbox.put(i)
  return { rt, repo, shown }
}

describe('a notification for a new briefing', () => {
  it('says only that it is here, the day and the built-in coach, once', async () => {
    const { rt, repo, shown } = await setUp({ items: [MONDAY] })
    expect(await notifyBriefings(repo, rt, NOW, true)).toBe(1)
    expect(shown).toEqual(['Your Monday briefing is here. From the Networking coach. Open CareerOS to read it.'])
    expect((await repo.prefs()).notifySince).toBe(MONDAY.at)
    expect(await notifyBriefings(repo, rt, NOW, true)).toBe(0)
    expect(shown).toHaveLength(1)
  })

  it('is off by default, and says nothing for briefings from before it was turned on', async () => {
    const off = await setUp({ prefs: { notify: undefined }, items: [MONDAY] })
    expect(await notifyBriefings(off.repo, off.rt, NOW, true)).toBe(0)
    const later = await setUp({ prefs: { notifySince: new Date(2026, 11, 1).toISOString() }, items: [MONDAY] })
    expect(await notifyBriefings(later.repo, later.rt, NOW, true)).toBe(0)
  })

  it('moves the mark with no notification while the person is looking, or on a break', async () => {
    const looking = await setUp({ items: [MONDAY] })
    expect(await notifyBriefings(looking.repo, looking.rt, NOW, false)).toBe(0)
    expect((await looking.repo.prefs()).notifySince).toBe(MONDAY.at)
    expect(await notifyBriefings(looking.repo, looking.rt, NOW, true)).toBe(0)
    const away = await setUp({ prefs: { breakUntil: 'open' }, items: [MONDAY] })
    expect(await notifyBriefings(away.repo, away.rt, NOW, true)).toBe(0)
    expect(away.shown).toEqual([])
    expect((await away.repo.prefs()).notifySince).toBe(MONDAY.at)
  })

  it('never for the person’s own chat, an item that is not a briefing, or one the inbox check leaves out', async () => {
    const at = new Date(2026, 11, 1, 9)
    const { rt, repo, shown } = await setUp({
      items: [
        briefing('b-chat', at, { via: 'chat' }),
        { id: 'n1', at: at.toISOString(), via: 'schedule', coach: 'networking', kind: 'note', text: 'Rest.' },
        briefing('b-bad', at, { due: 'soon' } as never)
      ]
    })
    expect(await notifyBriefings(repo, rt, NOW, true)).toBe(0)
    expect(shown).toEqual([])
  })

  it('a briefing made on open notifies too; a person’s own coach is never named', async () => {
    const own: Coach = {
      id: 'c-acme',
      name: 'Acme prep',
      purpose: 'Prep',
      voice: { preset: 'warm' },
      charter: '',
      toolGroups: ['jobs'],
      reads: ['jobs'],
      enabled: true
    } as Coach
    const { rt, repo, shown } = await setUp({
      coaches: [own],
      items: [briefing('open-c-acme', new Date(2026, 11, 4, 9, 30), { via: 'open', coach: 'c-acme' })]
    })
    expect(await notifyBriefings(repo, rt, NOW, true)).toBe(1)
    expect(shown).toEqual(['Your Friday briefing is here. Open CareerOS to read it.'])
  })

  it('shows nothing without permission, and still never says it twice', async () => {
    const { rt, repo, shown } = await setUp({ state: 'prompt', items: [MONDAY] })
    expect(await notifyBriefings(repo, rt, NOW, true)).toBe(0)
    expect(shown).toEqual([])
    expect((await repo.prefs()).notifySince).toBe(MONDAY.at)
  })

  it('a renamed built-in coach keeps its shipped name in the words', async () => {
    const renamed = {
      id: 'networking',
      builtIn: true,
      name: 'Sam at Datadog',
      purpose: 'x',
      voice: { preset: 'warm' },
      charter: '',
      toolGroups: ['network'],
      reads: ['network'],
      enabled: true
    } as Coach
    const { rt, repo, shown } = await setUp({ coaches: [renamed], items: [MONDAY] })
    await notifyBriefings(repo, rt, NOW, true)
    expect(shown).toEqual([briefingNotice('Monday', 'Networking coach')])
  })
})

describe('watching for briefings', () => {
  afterEach(() => vi.useRealTimers())

  it('does nothing where notifications are not available', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {})
    const inbox = vi.spyOn(repo.inbox, 'all')
    const stop = watchBriefings(repo, rt, 10)
    await new Promise((r) => setTimeout(r, 40))
    stop()
    expect(inbox).not.toHaveBeenCalled()
  })

  it('looks again on its interval in the installed window, until stopped', async () => {
    const { rt, repo } = await setUp()
    const prefs = vi.spyOn(repo, 'prefs')
    const stop = watchBriefings(repo, rt, 10)
    await vi.waitFor(() => expect(prefs.mock.calls.length).toBeGreaterThan(2))
    stop()
    const n = prefs.mock.calls.length
    await new Promise((r) => setTimeout(r, 40))
    expect(prefs.mock.calls.length).toBeLessThanOrEqual(n + 1)
  })
})
