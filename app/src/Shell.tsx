import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Repo } from './model/repo'
import type { Runtime } from './runtime/types'
import { FeedbackScreen } from './features/feedback'
import { FirstRun } from './features/firstrun'
import { TargetScreen } from './features/fit'
import { ProfileScreen } from './features/profile'
import { SettingsScreen } from './features/settings'
import { TargetsScreen } from './features/targets'
import { TodayScreen } from './features/today'
import { NAV } from './nav'
import { redirect, useRoute, type Route } from './router'
import { useShellData } from './shellData'
import { listFull, onListFull } from './runtime/limits'
import { Banner } from './ui'
import { TOO_MANY_ITEMS } from './features/messages'
import './shell.css'

// The component gallery is for building the app. It loads on demand in development, and the release leaves it out.
const Gallery = __RELEASE__ ? null : lazy(() => import('./ui/Gallery').then((m) => ({ default: m.Gallery })))

const EXEMPT: Route['name'][] = ['start', 'gallery', 'settings']
const initials = (name: string) =>
  (
    name
      .split(/\s+/)
      .map((w) => w.match(/\p{L}/u)?.[0] ?? '')
      .filter(Boolean)
      .slice(0, 2)
      .join('') || 'C'
  ).toUpperCase()

/** The sidebar (a top bar on a narrow screen), the skip link and the screen for the current address. */
export function Shell({
  rt,
  repo,
  onWrite
}: {
  rt: Runtime
  repo: Repo
  onWrite: (listener: () => void) => () => void
}) {
  const { hash, route } = useRoute()
  const data = useShellData(repo, hash, onWrite)
  const [busy, setBusy] = useState(false)
  const [autoRead, setAutoRead] = useState<string | null>(null)
  const [full, setFull] = useState(listFull)
  useEffect(() => onListFull(() => setFull(true)), [])
  const busyRef = useRef(false)
  const mounted = useRef(false)

  // Whatever is known about a first run is only trusted for the address it was read at, unless there is data.
  const ready = data.first !== null
  const trusted = data.hash === hash || data.first === false
  const exempt = EXEMPT.includes(route.name)
  const toFlow = !exempt && trusted && data.first === true
  useEffect(() => {
    if (toFlow) redirect('#/start')
  }, [toFlow])

  const hold = (on: boolean) => {
    busyRef.current = on
    setBusy(on)
  }
  // A restore or a delete writes for a long while. Settings stays on screen until it is done, whatever the address says.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (busyRef.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  // A new screen starts at its heading. Screens fill in a moment after they open, so look for it for a few seconds.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    let tries = 0
    const timer = setInterval(() => {
      const content = document.getElementById('content')
      const h1 = content?.querySelector('h1')
      if (
        content &&
        document.activeElement &&
        document.activeElement !== document.body &&
        content.contains(document.activeElement)
      ) {
        clearInterval(timer)
      } else if (h1) {
        h1.tabIndex = -1
        h1.focus()
        clearInterval(timer)
      } else if (++tries > 100) clearInterval(timer)
    }, 50)
    return () => clearInterval(timer)
  }, [hash])

  const shown: Route = busy ? { name: 'settings' } : route
  const screen = (() => {
    switch (shown.name) {
      case 'start':
        return <FirstRun repo={repo} rt={rt} onAdded={setAutoRead} />
      case 'gallery':
        return Gallery ? (
          <Suspense fallback={null}>
            <Gallery />
          </Suspense>
        ) : null
      case 'settings':
        return <SettingsScreen repo={repo} rt={rt} onBusy={hold} />
      case 'feedback':
        return trusted && !toFlow ? <FeedbackScreen rt={rt} /> : null
      case 'profile':
        return trusted && !toFlow ? (
          <ProfileScreen
            key={'add' in shown ? shown.add : 'bridge' in shown ? shown.bridge.id : ''}
            repo={repo}
            rt={rt}
            add={'add' in shown ? shown.add : undefined}
            bridge={'bridge' in shown ? shown.bridge : undefined}
          />
        ) : null
      case 'targets':
        return trusted && !toFlow ? <TargetsScreen repo={repo} rt={rt} /> : null
      case 'target':
        return trusted && !toFlow ? (
          <TargetScreen key={shown.id} repo={repo} rt={rt} targetId={shown.id} firstRun={autoRead === shown.id} />
        ) : null
      default:
        return trusted && !toFlow ? <TodayScreen repo={repo} /> : null
    }
  })()

  const current =
    shown.name === 'target' ? 'targets' : shown.name === 'gallery' || shown.name === 'start' ? '' : shown.name
  const toContent = (e: React.MouseEvent) => {
    e.preventDefault()
    const content = document.getElementById('content')
    const h1 = content?.querySelector('h1')
    const target = h1 ?? content
    if (target) {
      target.tabIndex = -1
      target.focus()
    }
  }

  if (!ready)
    return (
      <main className="page boot">
        <p role="status">Opening CareerOS…</p>
      </main>
    )
  return (
    <div className="shell">
      <a className="skip-link" href="#content" onClick={toContent}>
        Skip to content
      </a>
      <aside className="side">
        <div className="who">
          <span className="avatar" aria-hidden>
            {initials(data.name)}
          </span>
          <span className="who-name">{data.name}</span>
        </div>
        <nav aria-label="Main" className="nav">
          {NAV.map(({ id, label, hash: to, icon: Icon }) => (
            <a
              key={id}
              href={to}
              title={label}
              aria-current={current === id ? 'page' : undefined}
              aria-disabled={busy ? 'true' : undefined}
              onClick={(e) => {
                if (busyRef.current) e.preventDefault()
              }}
            >
              <Icon size={16} aria-hidden />
              <span className="label">{label}</span>
              {id === 'targets' && data.targets > 0 && <span className="n">{data.targets}</span>}
            </a>
          ))}
        </nav>
      </aside>
      <div id="content" className="shell-main">
        {full && (
          <div className="page shell-banner">
            <Banner tone="error">{TOO_MANY_ITEMS}</Banner>
          </div>
        )}
        {screen}
      </div>
    </div>
  )
}
