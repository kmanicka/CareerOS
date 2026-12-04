// Not built on state/async: this is a React hook, not a zustand store. It has no busy flag or save, and a failed
// read is silent on purpose, so it must not hold the app back. It also drops answers that a newer read replaced.
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadInbox, newCount } from './ai/inbox'
import { localDay } from './domain/days'
import { onBreak } from './domain/pace'
import type { Repo } from './model/repo'
import type { ConversationHead, Theme } from './model/types'

export interface ShellData {
  /** The address this was read for; null before the first read. */
  hash: string | null
  /** Nothing added yet and setup not skipped. null until known. */
  first: boolean | null
  targets: number
  /** Every conversation's head, most recently updated first. */
  conversations: ConversationHead[]
  /** The person's colour theme (Settings). */
  theme: Theme
  /** The one-time note that CareerOS now focuses on the US is waiting (#510). */
  usNote: boolean
  /** New items From Claude (PRD v2.5 5.3), shown beside Today; null on a break or when the inbox can't be read. */
  fromClaude: number | null
  /** False from a write until a read that started after it has come back, so nothing redirects on what was. */
  fresh: boolean
}

const WAIT = 120
const SETUP_ID = 'setup'

/**
 * Whether this is a new person: no sources, no records and no jobs, and setup not skipped (1.x's "Set up later",
 * kept in meta `setup`). A direction alone does not count.
 */
async function readNew(repo: Repo): Promise<{ first: boolean; targets: number }> {
  const [sources, records, targets, setup] = await Promise.all([
    repo.sources.all(),
    repo.records.all(),
    repo.targets.all(),
    repo.meta.get<{ dismissed?: boolean }>(SETUP_ID)
  ])
  const nothing = sources.length === 0 && records.length === 0 && targets.length === 0
  return { first: nothing && setup?.dismissed !== true, targets: targets.length }
}

const newestFirst = (a: ConversationHead, b: ConversationHead) => b.updatedAt.localeCompare(a.updatedAt)
// The rail still works when the conversations can't be read: it lists none.
const heads = (repo: Repo) =>
  repo.chats.list().then(
    (all) => all.sort(newestFirst),
    () => []
  )
// A theme that can't be read follows the system, with no note.
const prefsOf = (repo: Repo) =>
  repo.prefs().then(
    (p) => ({ theme: p.theme ?? 'system', usNote: p.usNote === true, away: onBreak(p, localDay(new Date())) }),
    () => ({ theme: 'system' as const, usNote: false, away: false })
  )
// Checked items only, not yet accepted; on a break they wait uncounted (PRD v2.5 9.4).
const inboxOf = (repo: Repo) => loadInbox(repo).then(newCount, () => null)
const withCount = ({ away, ...p }: Awaited<ReturnType<typeof prefsOf>>, count: number | null) => ({
  ...p,
  fromClaude: away ? null : count
})

/** What the rail and the first-run gate need, read again after writes and, until known, on each new address. */
export function useShellData(repo: Repo, hash: string, onWrite: (listener: () => void) => () => void): ShellData {
  const [data, setData] = useState<ShellData>({
    hash: null,
    first: null,
    targets: 0,
    conversations: [],
    theme: 'system',
    usNote: false,
    fromClaude: null,
    fresh: true
  })
  const [stale, setStale] = useState(false)
  const seq = useRef(0)
  const writes = useRef(0)
  const at = useRef(hash)
  at.current = hash
  const known = useRef<boolean | null>(null)
  known.current = data.first

  const load = useCallback(async () => {
    const mine = ++seq.current
    const forHash = at.current
    const after = writes.current
    const settled = () => {
      if (after === writes.current) setStale(false)
    }
    try {
      // Past first run the rail needs only the number of jobs and the conversations. With nothing left
      // (everything was deleted) the whole progress is read again, so first run can come back.
      if (known.current === false) {
        const [records, targets, conversations, prefs, count] = await Promise.all([
          repo.records.all(),
          repo.targets.all(),
          heads(repo),
          prefsOf(repo),
          inboxOf(repo)
        ])
        if (mine !== seq.current) return
        if (records.length > 0 || targets.length > 0) {
          const rest = withCount(prefs, count)
          setData({ hash: forHash, first: false, targets: targets.length, conversations, ...rest, fresh: true })
          settled()
          return
        }
      }
      const [p, conversations, prefs, count] = await Promise.all([
        readNew(repo),
        heads(repo),
        prefsOf(repo),
        inboxOf(repo)
      ])
      if (mine !== seq.current) return
      setData({
        hash: forHash,
        first: p.first,
        targets: p.targets,
        conversations,
        ...withCount(prefs, count),
        fresh: true
      })
      settled()
    } catch {
      // The screens say it when a read fails. A failed first read must not hold the whole app back or trap anyone in setup.
      if (mine !== seq.current) return
      setData((d) => (d.first === null ? { ...d, hash: forHash, first: false } : d))
      settled()
    }
  }, [repo])

  // Once it is known that there is data, a new address changes nothing here: only a write can.
  useEffect(() => {
    if (known.current !== false) void load()
  }, [hash, load])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = onWrite(() => {
      writes.current++
      setStale(true)
      clearTimeout(timer)
      timer = setTimeout(() => void load(), WAIT)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [onWrite, load])
  return stale ? { ...data, fresh: false } : data
}
