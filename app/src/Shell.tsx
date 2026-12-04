import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Ellipsis, Plus } from 'lucide-react'
import { cleanInbox } from './ai/inbox'
import type { Repo } from './model/repo'
import type { ConversationHead } from './model/types'
import type { Runtime } from './runtime/types'
import { CanvasContext, type CanvasApi, type CanvasPanel } from './features/canvas'
import { ChatScreen, ConversationMenu, coachFrom, coachOf } from './features/chat'
import { CoachEditorScreen, CoachScreen, CoachesScreen } from './features/coaches'
import { LearnScreen, PathScreen } from './features/learn'
import { ContactScreen, ImportScreen, NetworkScreen } from './features/network'
import { PermissionsScreen } from './features/permissions'
import { SampleScreen } from './features/sample'
import { TargetScreen } from './features/fit'
import { FactPanel, ProfileScreen } from './features/profile'
import { SettingsScreen } from './features/settings'
import { TargetsScreen } from './features/targets'
import { TodayScreen } from './features/today'
import { openBriefings, watchBriefings } from './features/inbox'
import { BAR_PAGES, NAV, NOTHING_NEW_FROM_CLAUDE, fromClaudeCount, type NavItem } from './nav'
import { chatHash, navigate, redirect, useRoute, type Route } from './router'
import { useShellData } from './shellData'
import { listFull, onListFull } from './runtime/limits'
import { AppShell, Avatar, Banner, Button, Canvas, RailItem, RailSection, TabBar, announce, applyTheme } from './ui'
import {
  GOT_IT,
  NOT_NOW,
  PICK_UP,
  TOO_MANY_ITEMS,
  UPDATED,
  US_NOTE,
  US_NOTE_TITLE,
  WELCOME_BACK
} from './features/messages'
import { daysBetween, localDay } from './domain/days'

/** Away this many days or more, the app says welcome back. */
const AWAY_DAYS = 21
import './shell.css'

// The component gallery is for building the app. It loads on demand in development, and the release leaves it out.
const Gallery = __RELEASE__ ? null : lazy(() => import('./ui/Gallery').then((m) => ({ default: m.Gallery })))

// The app frame's own few words (see the note at the top of features/messages.ts).
const BRAND = 'CareerOS'
const RAIL_LABEL = 'Conversations and pages'
const MENU_LABEL = 'Open conversations'
const NEW_CONVERSATION = 'New conversation'
const CONVERSATIONS = 'Conversations'
const TOPICS = 'Topics'
const JOBS = 'Jobs'
const MAIN = 'Main'
const FACT = 'Fact'
const CLOSE_PANEL = 'Close Details'
const TABS = 'Main sections'
const MORE = 'More'
const showing = (page: string) => `, showing ${page}`

/**
 * The 2.0 frame (docs/specs/shell.md): the rail with the conversations and the pages, the screen for the current
 * address in the main area, and the canvas, a side panel any screen can open through `useCanvas()`.
 */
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
  // The From Claude count beside Today is a number a screen reader doesn't see change: say each change, politely
  // (docs/design/2.5/nav.html). Not the first count, and not on a break, when there is none.
  const fromClaude = useRef<number | null>(null)
  useEffect(() => {
    const n = data.fromClaude
    const was = fromClaude.current
    if (data.hash === null || n === null) return
    fromClaude.current = n
    if (was !== null && was !== n) announce(fromClaudeCount(n)?.said ?? NOTHING_NEW_FROM_CLAUDE)
  }, [data.fromClaude, data.hash])
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(listFull)
  useEffect(() => onListFull(() => setFull(true)), [])
  // After weeks away, a quiet welcome back with one way in, never a list of what is overdue (PRD 6.7, #215).
  const [welcome, setWelcome] = useState(false)
  // After the data was updated at start (App.tsx, PRD 11.4): only a migration keeps a backup in the account, so the
  // latest one whose notice was not dismissed says so, until OK is pressed.
  const [updated, setUpdated] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const today = localDay(new Date())
    void repo.prefs().then(
      async (p) => {
        if (!alive) return
        if ((daysBetween(p.lastSeen, today) ?? 0) >= AWAY_DAYS) setWelcome(true)
        // The backup reminder on Today waits 30 days from the first start with it, so nobody sees it on day one.
        const next = {
          ...(p.lastSeen !== today ? { lastSeen: today } : {}),
          ...(!p.backupRemindFrom ? { backupRemindFrom: today } : {})
        }
        if (Object.keys(next).length) await repo.setPrefs(next).catch(() => undefined)
        // The inbox's clean-up on open (PRD v2.5 5.3): old items no one accepted, and the oldest past the most.
        await cleanInbox(repo).catch(() => undefined)
        // A coach's run that is due and left no briefing gets one made here (PRD v2.5 9.5, #539). Not waited for.
        void openBriefings(repo, rt)
        const [latest] = await repo.backups.list().catch(() => [])
        if (alive && latest && latest.id !== p.updateSeen) setUpdated(latest.id)
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [repo, rt])
  // In the installed window, a desktop notification for a new briefing, if the person turned it on (#540).
  useEffect(() => watchBriefings(repo, rt), [repo, rt])
  // After the format 4 migration, for someone who had chosen another country (#510): once, until OK is pressed.
  const [usSeen, setUsSeen] = useState(false)
  const dismissUs = () => {
    setUsSeen(true)
    void repo.setPrefs({ usNote: false }).catch(() => undefined)
  }
  const dismissUpdated = () => {
    if (updated) void repo.setPrefs({ updateSeen: updated }).catch(() => undefined)
    setUpdated(null)
  }
  const busyRef = useRef(false)
  const mounted = useRef(false)
  const newButton = useRef<HTMLButtonElement>(null)
  // The person's theme (Settings), read again after every write.
  useEffect(() => applyTheme(data.theme), [data.theme])

  // The canvas: what it shows, and the control that opened it, so closing can give focus back.
  // It belongs to the address it was opened at, so a new address closes it.
  const [opened, setPanel] = useState<{ panel: CanvasPanel; at: string } | null>(null)
  const panel = opened && opened.at === hash ? opened.panel : null
  const opener = useRef<HTMLElement | null>(null)
  const close = useCallback(() => {
    setPanel(null)
    const back = opener.current
    opener.current = null
    // After the canvas is gone; Canvas also returns focus to the control that first opened it.
    setTimeout(() => {
      if (back && back.isConnected) back.focus()
    }, 0)
  }, [])
  const canvas: CanvasApi = useMemo(
    () => ({
      open(p) {
        const active = document.activeElement as HTMLElement | null
        if (active && !active.closest('.ui-canvas')) opener.current = active
        setPanel({ panel: p, at: location.hash })
      },
      close
    }),
    [close]
  )

  // Whatever is known about a first run is only trusted for the address it was read at, unless there is data.
  const ready = data.first !== null
  const trusted = data.hash === hash || data.first === false
  // After a write (a conversation deleted, say), the home address redirects only once the rail is read again.
  // Today shown there meanwhile stays, so a write made on it does not draw it again.
  const settled = trusted && data.fresh
  // The home address opens Jobs once there is a job (PRD 6.1, D12); else the most recent conversation; with none,
  // Getting started for a new person, else Today.
  const homeTo =
    route.name !== 'home' || !settled || busy
      ? null
      : data.targets > 0
        ? '#/targets'
        : data.conversations.length
          ? chatHash(data.conversations[0].id)
          : data.first
            ? '#/start'
            : null
  useEffect(() => {
    if (homeTo) redirect(homeTo)
  }, [homeTo])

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
        return <ChatScreen repo={repo} rt={rt} id={null} start onWrite={onWrite} />
      case 'chat':
        return (
          <ChatScreen
            repo={repo}
            rt={rt}
            id={shown.id}
            coach={coachFrom(shown.coach)}
            job={shown.job}
            readFit={shown.fit}
            draftFollowUp={shown.followUp}
            showFlags={shown.flags}
            draftReferral={shown.referral}
            noteTo={shown.note}
            onWrite={onWrite}
          />
        )
      case 'gallery':
        return Gallery ? (
          <Suspense fallback={null}>
            <Gallery />
          </Suspense>
        ) : null
      case 'sample':
        return <SampleScreen />
      case 'permissions':
        return <PermissionsScreen />
      case 'settings':
        return (
          <SettingsScreen
            repo={repo}
            rt={rt}
            onBusy={hold}
            toYourData={'data' in shown}
            toFeedback={'feedback' in shown}
            toDiagnostics={'diagnostics' in shown}
          />
        )
      case 'network':
        return <NetworkScreen repo={repo} rt={rt} />
      case 'networkImport':
        return <ImportScreen repo={repo} />
      case 'contact':
        return <ContactScreen key={shown.id} repo={repo} id={shown.id} />
      case 'learn':
        return <LearnScreen repo={repo} rt={rt} />
      case 'path':
        return <PathScreen key={shown.id} repo={repo} id={shown.id} />
      case 'coaches':
        return <CoachesScreen repo={repo} />
      case 'coach':
        return <CoachScreen key={shown.id} repo={repo} id={shown.id} />
      case 'coachEdit':
        return <CoachEditorScreen key={shown.id ?? ''} repo={repo} id={shown.id} />
      case 'profile':
        return (
          <ProfileScreen
            key={
              'add' in shown
                ? shown.add
                : 'bridge' in shown
                  ? shown.bridge.id
                  : 'hand' in shown
                    ? 'hand'
                    : 'addBreak' in shown
                      ? 'break'
                      : ''
            }
            repo={repo}
            rt={rt}
            add={'add' in shown ? shown.add : undefined}
            hand={'hand' in shown}
            addBreak={'addBreak' in shown}
            bridge={'bridge' in shown ? shown.bridge : undefined}
          />
        )
      case 'targets':
        return <TargetsScreen repo={repo} rt={rt} />
      case 'target':
        return <TargetScreen key={shown.id} repo={repo} rt={rt} targetId={shown.id} />
      case 'home':
        return trusted && !homeTo ? <TodayScreen repo={repo} rt={rt} /> : null
      default:
        return <TodayScreen repo={repo} rt={rt} />
    }
  })()

  const current =
    shown.name === 'home'
      ? 'today'
      : shown.name === 'target'
        ? 'targets'
        : shown.name === 'gallery' || shown.name === 'start' || shown.name === 'sample' || shown.name === 'chat'
          ? ''
          : shown.name === 'permissions'
            ? 'settings'
            : shown.name === 'coach' || shown.name === 'coachEdit'
              ? 'coaches'
              : shown.name === 'contact' || shown.name === 'networkImport'
                ? 'network'
                : shown.name === 'path'
                  ? 'learn'
                  : shown.name
  const currentChat = shown.name === 'chat' ? shown.id : null
  const count = fromClaudeCount(data.fromClaude)
  const asTab = (n: NavItem) => ({
    id: n.id,
    label: n.label,
    href: n.hash,
    icon: <n.icon size={20} aria-hidden />,
    current: current === n.id,
    ...(n.id === 'today' && count ? { count: count.shown, note: `, ${count.said}` } : {})
  })
  const morePage = NAV.slice(BAR_PAGES).find((n) => n.id === current)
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

  const topics = data.conversations.filter((c) => c.topic.kind === 'topic')
  const jobs = data.conversations.filter((c) => c.topic.kind === 'job')
  const item = (c: ConversationHead) => {
    const coach = coachOf(c.coach)
    return (
      <RailItem
        key={c.id}
        icon={<Avatar initial={coach.initial} coach={c.coach} size="sm" />}
        title={c.title}
        sub={coach.name}
        href={chatHash(c.id)}
        current={currentChat === c.id}
        disabled={busy}
        menu={<ConversationMenu repo={repo} conv={c} inRail disabled={busy} after={() => newButton.current} />}
      />
    )
  }

  // The pages lead, since they are where the work lives in 2.5; New conversation and the conversations follow.
  const rail = (
    <>
      <div className="shell-brand type-display">{BRAND}</div>
      <nav aria-label={MAIN} className="shell-pages">
        <RailSection>
          {NAV.map(({ id, label, hash: to, icon: Icon }) => (
            <RailItem
              key={id}
              icon={<Icon size={18} aria-hidden />}
              title={
                // The whole name is one hidden run of text, so it reads "Today, 3 new from Claude" with no stray space
                // before the comma (#538).
                id === 'today' && count ? (
                  <>
                    <span aria-hidden>{label}</span>
                    <span className="sr-only">
                      {label}, {count.said}
                    </span>
                  </>
                ) : (
                  label
                )
              }
              href={to}
              current={current === id}
              disabled={busy}
              trailing={
                id === 'targets' && data.targets > 0 ? (
                  String(data.targets)
                ) : id === 'today' && count ? (
                  <span className="nav-count" aria-hidden>
                    {count.shown}
                  </span>
                ) : undefined
              }
            />
          ))}
        </RailSection>
      </nav>
      <div className="shell-convs-block">
        <Button
          ref={newButton}
          className="shell-new"
          disabled={busy}
          onClick={() => {
            if (!busyRef.current) navigate('#/c/new')
          }}
        >
          <Plus size={16} aria-hidden />
          {NEW_CONVERSATION}
        </Button>
        {data.conversations.length > 0 && (
          <nav aria-label={CONVERSATIONS} className="shell-convs">
            {topics.length > 0 && <RailSection title={TOPICS}>{topics.map(item)}</RailSection>}
            {jobs.length > 0 && <RailSection title={JOBS}>{jobs.map(item)}</RailSection>}
          </nav>
        )}
      </div>
    </>
  )

  return (
    <CanvasContext.Provider value={canvas}>
      <a className="skip-link" href="#content" onClick={toContent}>
        Skip to content
      </a>
      <AppShell
        // One main landmark per page: screens with their own <main> get a plain wrapper, the chat and gallery don't.
        mainAs={shown.name === 'chat' || shown.name === 'start' || shown.name === 'gallery' ? 'main' : 'div'}
        railLabel={RAIL_LABEL}
        tabs={
          // The first pages in the rail's order, then More for the rest; the menu button at the top opens the
          // conversations.
          <TabBar
            label={TABS}
            tabs={NAV.slice(0, BAR_PAGES).map(asTab)}
            more={{
              label: MORE,
              icon: <Ellipsis size={20} aria-hidden />,
              tabs: NAV.slice(BAR_PAGES).map(asTab),
              note: morePage && showing(morePage.label)
            }}
          />
        }
        menuLabel={MENU_LABEL}
        brand={BRAND}
        rail={rail}
        canvas={
          panel ? (
            <Canvas title={panel.kind === 'fact' ? FACT : panel.title} closeLabel={CLOSE_PANEL} onClose={close}>
              {panel.kind === 'fact' ? <FactPanel key={panel.id} repo={repo} rt={rt} id={panel.id} /> : panel.body}
            </Canvas>
          ) : undefined
        }
      >
        <div id="content" className={`shell-content${shown.name === 'chat' ? ' is-chat' : ''}`}>
          {full && (
            <div className="page shell-banner">
              <Banner tone="error">{TOO_MANY_ITEMS}</Banner>
            </div>
          )}
          {updated && (
            <div className="page shell-banner" role="region" aria-label={UPDATED}>
              <Banner>
                {UPDATED}{' '}
                <Button size="sm" variant="ghost" onClick={dismissUpdated}>
                  {GOT_IT}
                </Button>
              </Banner>
            </div>
          )}
          {data.usNote && !usSeen && (
            <div className="page shell-banner" role="region" aria-labelledby="us-note">
              <Banner>
                <div className="us-note">
                  <p id="us-note">
                    <b>{US_NOTE_TITLE}</b>
                  </p>
                  <p>{US_NOTE}</p>
                  <div className="row-start">
                    <Button size="sm" onClick={dismissUs}>
                      {GOT_IT}
                    </Button>
                  </div>
                </div>
              </Banner>
            </div>
          )}
          {welcome && (
            <div className="page shell-banner" role="region" aria-label={WELCOME_BACK}>
              <Banner>
                {WELCOME_BACK}{' '}
                {data.conversations[0] && (
                  <a href={chatHash(data.conversations[0].id)} onClick={() => setWelcome(false)}>
                    {PICK_UP}
                  </a>
                )}{' '}
                <Button size="sm" variant="ghost" onClick={() => setWelcome(false)}>
                  {NOT_NOW}
                </Button>
              </Banner>
            </div>
          )}
          {screen}
        </div>
      </AppShell>
    </CanvasContext.Provider>
  )
}
