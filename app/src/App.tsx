import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Shell } from './Shell'
import { createRepo, type Repo } from './model/repo'
import { getRuntime, type Runtime } from './runtime'
import { Button, Empty, ToastHost } from './ui'
import { watchStore } from './watchStore'

type Boot = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; rt: Runtime; repo: Repo }

/** Opens the runtime once for the whole app. If it, or the store behind it, cannot be reached, says so and offers another try. */
export function App({ boot = getRuntime }: { boot?: () => Promise<Runtime> }) {
  const [state, setState] = useState<Boot>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const listeners = useRef(new Set<() => void>())
  const onWrite = useCallback((fn: () => void) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  useEffect(() => {
    let alive = true
    setState({ status: 'loading' })
    void (async () => {
      try {
        const rt = watchStore(await boot(), () => listeners.current.forEach((fn) => fn()))
        const repo = createRepo(rt.store)
        await repo.direction() // a first read: if the store cannot be reached, it fails here and not on some screen
        if (alive) setState({ status: 'ready', rt, repo })
      } catch {
        if (alive) setState({ status: 'failed' })
      }
    })()
    return () => {
      alive = false
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const body = useMemo(() => {
    if (state.status === 'ready') return <Shell rt={state.rt} repo={state.repo} onWrite={onWrite} />
    if (state.status === 'failed') {
      return (
        <main className="page boot">
          <Empty
            title="CareerOS can't reach your saved data here. Open it in the Claude app and try again."
            action={
              <Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            }
          />
        </main>
      )
    }
    return (
      <main className="page boot">
        <p role="status">Opening CareerOS…</p>
      </main>
    )
  }, [state, onWrite])

  return (
    <>
      {body}
      <ToastHost />
    </>
  )
}
