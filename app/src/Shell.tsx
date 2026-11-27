import { useEffect, useRef, useState } from 'react'
import type { Repo } from './model/repo'
import type { Runtime } from './runtime/types'
import { Gallery } from './ui/Gallery'
import { Empty } from './ui'
import { FirstRun } from './features/firstrun'
import { TargetScreen } from './features/fit'
import { ProfileScreen } from './features/profile'
import { SettingsScreen } from './features/settings'
import { TargetsScreen } from './features/targets'
import { TodayScreen } from './features/today'
import { NAV } from './nav'
import { redirect, useRoute, type Route } from './router'
import { useShellData } from './shellData'
import './shell.css'

const EXEMPT: Route['name'][] = ['start', 'gallery', 'settings']
const initials = (name: string) => (name.split(/\s+/).map((w) => w.match(/\p{L}/u)?.[0] ?? '').filter(Boolean).slice(0, 2).join('') || 'C').toUpperCase()

function Feedback() {
  return (
    <main className="page">
      <h1>Feedback</h1>
      <Empty title="Nothing to show yet">What you learn from your applications will be gathered here.</Empty>
    </main>
  )
}

/** The sidebar (a top bar on a narrow screen), the skip link and the screen for the current address. */
export function Shell({ rt, repo, onWrite }: { rt: Runtime; repo: Repo; onWrite: (listener: () => void) => () => void }) {
  const { hash, route } = useRoute()
  const data = useShellData(repo, hash, onWrite)
  const [busy, setBusy] = useState(false)
  const [autoRead, setAutoRead] = useState<string | null>(null)
  const busyRef = useRef(false)
  const locked = useRef('')
  const mounted = useRef(false)

  // Whatever is known about a first run is only trusted for the address it was read at, unless there is data.
  const ready = data.first !== null
  const trusted = data.hash === hash || data.first === false
  const exempt = EXEMPT.includes(route.name)
  const toFlow = !exempt && trusted && data.first === true
  useEffect(() => { if (toFlow) redirect('#/start') }, [toFlow])

  const hold = (on: boolean) => {
    busyRef.current = on
    if (on) locked.current = location.hash
    setBusy(on)
  }
  // A restore or a delete writes for a long while. Leaving would hide the progress, so the address is held.
  useEffect(() => {
    const back = () => { if (busyRef.current && location.hash !== locked.current) location.hash = locked.current }
    const warn = (e: BeforeUnloadEvent) => { if (busyRef.current) e.preventDefault() }
    window.addEventListener('hashchange', back)
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('hashchange', back); window.removeEventListener('beforeunload', warn) }
  }, [])

  // A new screen starts at its heading. Screens fill in a moment after they open, so look for it for a few seconds.
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    let tries = 0
    const timer = setInterval(() => {
      const content = document.getElementById('content')
      const h1 = content?.querySelector('h1')
      if (content && document.activeElement && document.activeElement !== document.body && content.contains(document.activeElement)) {
        clearInterval(timer)
      } else if (h1) {
        h1.tabIndex = -1
        h1.focus()
        clearInterval(timer)
      } else if (++tries > 100) clearInterval(timer)
    }, 50)
    return () => clearInterval(timer)
  }, [hash])

  const screen = (() => {
    switch (route.name) {
      case 'start': return <FirstRun repo={repo} rt={rt} onAdded={setAutoRead} />
      case 'gallery': return <Gallery />
      case 'settings': return <SettingsScreen repo={repo} rt={rt} onBusy={hold} />
      case 'feedback': return trusted && !toFlow ? <Feedback /> : null
      case 'profile': return trusted && !toFlow ? <ProfileScreen repo={repo} rt={rt} /> : null
      case 'targets': return trusted && !toFlow ? <TargetsScreen repo={repo} rt={rt} /> : null
      case 'target': return trusted && !toFlow ? <TargetScreen key={route.id} repo={repo} rt={rt} targetId={route.id} firstRun={autoRead === route.id} /> : null
      default: return trusted && !toFlow ? <TodayScreen repo={repo} /> : null
    }
  })()

  const current = route.name === 'target' ? 'targets' : route.name === 'gallery' || route.name === 'start' ? '' : route.name
  const toContent = (e: React.MouseEvent) => {
    e.preventDefault()
    const content = document.getElementById('content')
    const h1 = content?.querySelector('h1')
    const target = h1 ?? content
    if (target) { target.tabIndex = -1; target.focus() }
  }

  if (!ready) return <main className="page boot"><p role="status">Opening CareerOS…</p></main>
  return (
    <div className="shell">
      <a className="skip-link" href="#content" onClick={toContent}>Skip to content</a>
      <aside className="side">
        <div className="who">
          <span className="avatar" aria-hidden>{initials(data.name)}</span>
          <span className="who-name">{data.name}</span>
        </div>
        <nav aria-label="Main" className="nav">
          {NAV.map(({ id, label, hash: to, icon: Icon }) => (
            <a
              key={id} href={to} title={label} aria-current={current === id ? 'page' : undefined} aria-disabled={busy ? 'true' : undefined}
              onClick={(e) => { if (busyRef.current) e.preventDefault() }}
            >
              <Icon size={16} aria-hidden />
              <span className="label">{label}</span>
              {id === 'targets' && data.targets > 0 && <span className="n">{data.targets}</span>}
            </a>
          ))}
        </nav>
      </aside>
      <div id="content" className="shell-main">{screen}</div>
    </div>
  )
}
