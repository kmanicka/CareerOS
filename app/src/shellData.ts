// Not built on state/async: this is a React hook, not a zustand store. It has no busy flag or save, and a failed
// read is silent on purpose, so it must not hold the app back. It also drops answers that a newer read replaced.
import { useCallback, useEffect, useRef, useState } from 'react'
import { isFirstRun, readProgress } from './features/firstrun'
import type { Repo } from './model/repo'
import type { Rec } from './model/types'

export interface ShellData {
  /** The address this was read for; null before the first read. */
  hash: string | null
  /** Nothing added yet and setup not skipped. null until known. */
  first: boolean | null
  name: string
  targets: number
}

const WAIT = 120

/** What the sidebar and the first-run gate need, read again after writes and, until known, on each new address. */
export function useShellData(repo: Repo, hash: string, onWrite: (listener: () => void) => () => void): ShellData {
  const [data, setData] = useState<ShellData>({ hash: null, first: null, name: 'CareerOS', targets: 0 })
  const seq = useRef(0)
  const at = useRef(hash)
  at.current = hash
  const known = useRef<boolean | null>(null)
  known.current = data.first

  const load = useCallback(async () => {
    const mine = ++seq.current
    const forHash = at.current
    try {
      const nameOf = (records: Rec[]) => {
        const person = records.find((r) => r.kind === 'person' && r.prov.review !== 'rejected')
        return (person?.kind === 'person' && person.name.trim()) || 'CareerOS'
      }
      // Past first run the sidebar needs only the person's name and the number of jobs. With nothing left
      // (everything was deleted) the whole progress is read again, so first run can come back.
      if (known.current === false) {
        const [records, targets] = await Promise.all([repo.records.all(), repo.targets.all()])
        if (mine !== seq.current) return
        if (records.length > 0 || targets.length > 0) {
          setData({ hash: forHash, first: false, name: nameOf(records), targets: targets.length })
          return
        }
      }
      const p = await readProgress(repo)
      if (mine !== seq.current) return
      setData({ hash: forHash, first: isFirstRun(p, p.skipped), name: nameOf(p.records), targets: p.targets.length })
    } catch {
      // The screens say it when a read fails. A failed first read must not hold the whole app back or trap anyone in setup.
      if (mine === seq.current) setData((d) => (d.first === null ? { ...d, hash: forHash, first: false } : d))
    }
  }, [repo])

  // Once it is known that there is data, a new address changes nothing here: only a write can.
  useEffect(() => {
    if (known.current !== false) void load()
  }, [hash, load])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = onWrite(() => {
      clearTimeout(timer)
      timer = setTimeout(() => void load(), WAIT)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [onWrite, load])
  return data
}
