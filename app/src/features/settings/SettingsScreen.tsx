import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { deleteAllConversations } from '../../domain/conversations'
import { localDay } from '../../domain/days'
import { RestoreError, checkBackup, exportBackup, importBackup } from '../../model/backup'
import { SHARDED, type Repo, type Sharded } from '../../model/repo'
import type { BackupHead, Diagnostic, Prefs, Theme } from '../../model/types'
import { coachMode, type CoachMode } from '../chat'
import { FEEDBACK, FeedbackForm } from '../feedback'
import { CAPS, NEAR_FULL } from '../../runtime/limits'
import type { NotifyState, Runtime } from '../../runtime/types'
import { navigate } from '../../router'
import {
  Banner,
  Button,
  Card,
  Field,
  KeyboardMap,
  PageHeader,
  Segmented,
  Switch,
  announce,
  applyTheme,
  focusSoon
} from '../../ui'
import {
  BREAK_FOR,
  BREAK_HINT,
  BREAK_STARTED,
  KEYMAP,
  KEYMAP_CLOSE,
  KEYMAP_TITLE,
  PACE,
  PICK_UP_AGAIN,
  PICKED_UP,
  QUIET_HINT,
  QUIET_MODE,
  SAVE_FAILED,
  STEP_FAILED,
  TAKE_A_BREAK,
  onBreakUntil
} from '../messages'
import { breakEnd, onBreak } from '../../domain/pace'
import {
  ABOUT_COACHES,
  APPEARANCE,
  APP,
  COACHES_NOT_PEOPLE,
  CONVERSATIONS,
  CONVERSATIONS_KEEP,
  CONVERSATIONS_NOT_DELETED,
  DELETE_ALL_CONVERSATIONS,
  DELETE_KEEPS_LIST,
  EVERYTHING_REMOVES,
  WHAT_A_DELETE_KEEPS,
  DOWNLOAD_PRE_UPDATE,
  LEDE,
  SHOW_CHECKS,
  SHOW_CHECKS_HINT,
  SUPPORT,
  SUPPORT_LEAD,
  supportResources,
  SUPPORT_ENGLISH_ONLY,
  THEME,
  THEMES,
  THEME_HINT,
  conversationCount,
  conversationsDeleted,
  deleteAllWarning,
  deleteConversations,
  BACKUP_FILE,
  BACKUP_HINT,
  BACKUP_NOT_SAVED,
  CANCEL,
  DELETED,
  DELETE_EVERYTHING,
  DELETE_STARTED,
  DELETE_FAILED,
  DELETE_HINT,
  EXPORT_BACKUP,
  INSTALL,
  INSTALLED,
  INSTALL_ELSEWHERE,
  KEEP_OPEN,
  NOTIFY,
  NOTIFY_DENIED,
  NOTIFY_HINT,
  NEEDS_APP,
  NEVER_SENT_LEAD,
  NEVER_SENT_LIST,
  PRIVACY,
  PRIVACY_HEADING,
  REFUSED,
  RESTORE,
  RESTORED,
  RESTORE_STARTED,
  RESTORE_BACKUP,
  RESTORE_PARTIAL,
  RESTORE_UNDONE,
  RESTORE_WARNING,
  SETTINGS,
  TYPE_DELETE,
  SEE_SAMPLE,
  WHAT_IT_CAN_DO,
  YOUR_DATA,
  NEAR_FULL_NOTE,
  itemCount,
  savedAs,
  version,
  workProgress,
  HEAR,
  HEAR_AS_IT_ARRIVES,
  HEAR_COMPLETE,
  HEAR_HINT,
  COACH_REPLIES,
  MODE_WORDS,
  SEND_CTRL_ENTER,
  SEND_ENTER,
  SEND_WITH,
  SEND_WITH_HINT,
  SHOW_SHORTCUTS,
  TYPING,
  CLEAR_DIAGNOSTICS,
  CHAT_TURNS,
  COPY_TURN_SUMMARY,
  turnLines,
  COPY,
  COPY_DIAGNOSTICS,
  DIAGNOSTICS,
  DIAGNOSTICS_CLEARED,
  DIAGNOSTICS_COPIED,
  DIAGNOSTICS_LEAD,
  DIAGNOSTICS_NOT_CLEARED,
  DIAGNOSTICS_NOT_COPIED,
  DIAGNOSTICS_PREVIEW,
  MOST_SENT,
  NO_TEXT_IN_IT,
  callsThisWeek,
  couldNotFinish,
  taskSent
} from './copy'
import { diagnosticsJson, summarise, turnSummary, turnSummaryJson } from './diagnostics'
import './settings.css'

type Work = { kind: 'restore' | 'delete'; done: number; total: number } | null

const THEME_OPTIONS = (['system', 'light', 'dark'] as const).map((id) => ({ id, label: THEMES[id] }))

/** One section of the page: a card whose title is the section's heading. */
function Section({
  title,
  children,
  sectionRef
}: {
  title: string
  children: ReactNode
  sectionRef?: Ref<HTMLElement>
}) {
  return (
    <section className="settings-section" aria-label={title} ref={sectionRef}>
      <Card title={title} titleAs="h2">
        {children}
      </Card>
    </section>
  )
}

/**
 * Appearance, the conversations, the support lines, backup, restore, delete everything, the coaches, install, version,
 * feedback for the maker, the diagnostics log and the privacy note (docs/specs/settings.md).
 */
export function SettingsScreen({
  repo,
  rt,
  onBusy,
  today = () => new Date(),
  toYourData = false,
  toFeedback = false,
  toDiagnostics = false
}: {
  repo: Repo
  rt: Runtime
  onBusy?: (busy: boolean) => void
  today?: () => Date
  /** Opened from Today's backup reminder: focus goes to the Your data heading. */
  toYourData?: boolean
  /** Opened at the old Feedback address: focus goes to the Feedback heading. */
  toFeedback?: boolean
  /** Opened from the set-replies note in a conversation (#517): focus goes to the Diagnostics heading. */
  toDiagnostics?: boolean
}) {
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [work, setWork] = useState<Work>(null)
  const [typed, setTyped] = useState('')
  const [install, setInstall] = useState<'available' | 'installed' | 'unavailable'>('unavailable')
  const [browser, setBrowser] = useState(true)
  // Desktop notifications for a new briefing (#540): only where the installed window offers them.
  const [canNotify, setCanNotify] = useState(false)
  const [notifyState, setNotifyState] = useState<NotifyState>('unavailable')
  const [prefs, setPrefsShown] = useState<Prefs | null>(null)
  // Which way the coach answers here, as a conversation would choose it (#334).
  const [mode, setMode] = useState<CoachMode>('guided')
  useEffect(() => {
    let live = true
    void coachMode(rt).then((m) => live && setMode(m))
    return () => {
      live = false
    }
  }, [rt])
  const [keymap, setKeymap] = useState(false)
  const [convs, setConvs] = useState<number | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [deletingAll, setDeletingAll] = useState(false)
  // The latest backup kept in the account before an update (App.tsx), if there is one.
  const [preUpdate, setPreUpdate] = useState<BackupHead | null>(null)
  // How many of each split kind are kept, shown only once one of them is near its cap (runtime/limits.ts).
  const [counts, setCounts] = useState<Partial<Record<Sharded, number>>>({})
  // The diagnostics log (#289), read on opening; null until read, and when it can't be read.
  const [diag, setDiag] = useState<Diagnostic[] | null>(null)
  const [preview, setPreviewText] = useState<string | null>(null)
  // Which copy the preview is for: its group is named after the button that opened it (#463).
  const [previewOf, setPreviewOf] = useState<string>('')
  const previewRef = useRef<HTMLDivElement>(null)
  /** Opens the preview, says so, and moves focus to it; closing it puts focus back on the button that opened it. */
  const setPreview = (text: string | null, of = '') => {
    setPreviewText(text)
    if (text === null) return
    setPreviewOf(of)
    announce(DIAGNOSTICS_PREVIEW)
    focusSoon(() => previewRef.current?.querySelector('textarea'))
  }
  const paceRef = useRef<HTMLDivElement>(null)
  /** A break control replaces the buttons that were pressed: say what changed, and keep focus in the same place. */
  const pace = (p: Partial<Prefs>, said: string) => {
    announce(said)
    void choose(p)
    focusSoon(() => paceRef.current?.querySelector('button'))
  }
  const pick = useRef<HTMLInputElement>(null)
  const convCard = useRef<HTMLElement>(null)
  const yourData = useRef<HTMLElement>(null)
  useEffect(() => {
    if (toYourData) focusSoon(() => yourData.current?.querySelector('h2'))
  }, [toYourData])
  const feedback = useRef<HTMLElement>(null)
  useEffect(() => {
    if (toFeedback) focusSoon(() => feedback.current?.querySelector('h2'))
  }, [toFeedback])
  const diagnostics = useRef<HTMLElement>(null)
  useEffect(() => {
    if (toDiagnostics) focusSoon(() => diagnostics.current?.querySelector('h2'))
  }, [toDiagnostics])
  const alive = useRef(true)
  useEffect(
    () => () => {
      alive.current = false
    },
    []
  )
  useEffect(() => {
    void rt.install.state().then(
      (s) => {
        if (alive.current) setInstall(s)
      },
      () => {}
    )
    void rt.browser.available().then(
      (b) => {
        if (alive.current) setBrowser(b)
      },
      () => {}
    )
    void rt.notifications.available().then(
      async (yes) => {
        if (!yes) return
        const s = await rt.notifications.state()
        if (!alive.current) return
        setCanNotify(true)
        setNotifyState(s)
      },
      () => {}
    )
  }, [rt])
  // Read once on opening; the conversation's Show checks reads the same saved choice when it opens.
  useEffect(() => {
    void repo.prefs().then(
      (p) => {
        if (alive.current) setPrefsShown(p)
      },
      () => {
        if (alive.current) setPrefsShown({ showChecks: false })
      }
    )
    void countConversations()
    void countItems()
    void readDiagnostics()
    void repo.backups.list().then(
      ([latest]) => {
        if (alive.current) setPreUpdate(latest ?? null)
      },
      () => {}
    )
  }, [repo]) // eslint-disable-line react-hooks/exhaustive-deps

  const busy = work !== null || deletingAll

  async function countConversations() {
    try {
      const n = (await repo.chats.list()).length
      if (alive.current) setConvs(n)
    } catch {
      /* the count is left out; Delete all conversations stays off */
    }
  }

  async function countItems() {
    try {
      await Promise.all(SHARDED.map((k) => repo[k].all()))
      if (alive.current) setCounts(repo.counts())
    } catch {
      /* the counts are left out */
    }
  }
  async function readDiagnostics() {
    try {
      const all = await repo.diagnostics.all()
      if (alive.current) setDiag(all)
    } catch {
      /* the section shows no counts */
    }
  }
  const week = diag && summarise(diag, today())
  const replies = diag && turnSummary(diag)

  async function copyDiagnostics() {
    if (preview === null) return
    try {
      if (!navigator.clipboard) throw new Error('no clipboard')
      await navigator.clipboard.writeText(preview)
      if (!alive.current) return
      setPreview(null)
      setMessage({ tone: 'info', text: DIAGNOSTICS_COPIED })
      announce(DIAGNOSTICS_COPIED)
    } catch {
      // The preview stays, so the text can be selected and copied by hand.
      if (alive.current) setMessage({ tone: 'error', text: DIAGNOSTICS_NOT_COPIED })
    }
  }

  async function clearDiagnostics() {
    setMessage(null)
    setPreview(null)
    try {
      await repo.diagnostics.clear()
      if (!alive.current) return
      setMessage({ tone: 'info', text: DIAGNOSTICS_CLEARED })
      announce(DIAGNOSTICS_CLEARED)
    } catch {
      if (alive.current) setMessage({ tone: 'error', text: DIAGNOSTICS_NOT_CLEARED })
    }
    await readDiagnostics()
  }

  const nearFull = SHARDED.some((k) => (counts[k] ?? 0) >= CAPS[k] * NEAR_FULL)

  /** Shows a choice at once and saves it; if the save fails, the choice goes back and the page says so. */
  /** Turning it on asks the installed window first, from this click; it is on only once allowed. */
  async function turnNotify(on: boolean) {
    if (!on) return void choose({ notify: false })
    const s = await rt.notifications.ask()
    if (!alive.current) return
    setNotifyState(s)
    if (s === 'granted') await choose({ notify: true, notifySince: today().toISOString() })
    else if (s === 'denied') announce(NOTIFY_DENIED)
  }

  async function choose(next: Partial<Prefs>) {
    if (!prefs) return
    const before = prefs
    setPrefsShown({ ...prefs, ...next })
    if (next.theme) applyTheme(next.theme)
    try {
      await repo.setPrefs(next)
    } catch {
      if (!alive.current) return
      setPrefsShown(before)
      if (next.theme) applyTheme(before.theme)
      setMessage({ tone: 'error', text: SAVE_FAILED })
    }
  }

  const askDeleteAll = () => {
    setConfirmAll(true)
    focusSoon(() => convCard.current?.querySelector<HTMLElement>('[data-focus="cancel-all"]'))
  }
  const cancelDeleteAll = () => {
    setConfirmAll(false)
    focusSoon(() => convCard.current?.querySelector<HTMLElement>('[data-focus="delete-all"]'))
  }
  async function deleteAll() {
    setMessage(null)
    setDeletingAll(true)
    try {
      const n = await deleteAllConversations(repo)
      if (!alive.current) return
      setMessage({ tone: 'info', text: conversationsDeleted(n) })
      announce(conversationsDeleted(n))
    } catch {
      if (!alive.current) return
      // An error banner is an alert, so it is said as it appears.
      setMessage({ tone: 'error', text: CONVERSATIONS_NOT_DELETED })
    } finally {
      if (alive.current) {
        setDeletingAll(false)
        setConfirmAll(false)
        await countConversations()
        // The button that was pressed is gone: focus goes to the section's heading.
        focusSoon(() => convCard.current?.querySelector('h2'))
      }
    }
  }

  // The request may be refused or fail; either way, read the state again so the screen says what is true.
  async function requestInstall() {
    try {
      await rt.install.request()
    } catch {
      /* the state read below says where it stands */
    }
    try {
      const s = await rt.install.state()
      if (alive.current) setInstall(s)
    } catch {
      /* keep what is shown */
    }
  }

  /** Runs a long write. Says whether it finished; on failure `failure` is shown and the screen stays as it is. */
  async function run(
    kind: 'restore' | 'delete',
    failure: string | ((e: unknown) => string),
    job: (progress: (d: number, t: number) => void) => Promise<void>
  ): Promise<boolean> {
    setMessage(null)
    // A screen reader hears that it started and how it ended, not every record on the way.
    announce(kind === 'restore' ? RESTORE_STARTED : DELETE_STARTED)
    setWork({ kind, done: 0, total: 0 })
    onBusy?.(true)
    let ok = false
    try {
      await job((done, total) => {
        if (alive.current) setWork({ kind, done, total })
      })
      ok = true
      announce(kind === 'restore' ? RESTORED : DELETED)
    } catch (e) {
      if (alive.current) setMessage({ tone: 'error', text: typeof failure === 'string' ? failure : failure(e) })
      announce(STEP_FAILED)
    } finally {
      if (alive.current) setWork(null)
      onBusy?.(false)
    }
    return ok
  }

  async function exportNow() {
    setMessage(null)
    try {
      const name = `careeros-backup-${today().toISOString().slice(0, 10)}.json`
      const ok = await rt.files.save(name, await exportBackup(repo))
      // Today's backup reminder counts from here; a file that was not saved changes nothing.
      if (ok) await repo.setPrefs({ lastBackupAt: localDay(today()) }).catch(() => undefined)
      setMessage(ok ? { tone: 'info', text: savedAs(name) } : { tone: 'error', text: BACKUP_NOT_SAVED })
    } catch {
      setMessage({ tone: 'error', text: SAVE_FAILED })
    }
  }

  async function downloadPreUpdate() {
    if (!preUpdate) return
    setMessage(null)
    try {
      const json = await repo.backups.get(preUpdate.id)
      if (json === null) throw new Error('backup-gone')
      const name = `careeros-backup-before-update-${preUpdate.at.slice(0, 10)}.json`
      const ok = await rt.files.save(name, json)
      setMessage(ok ? { tone: 'info', text: savedAs(name) } : { tone: 'error', text: BACKUP_NOT_SAVED })
    } catch {
      setMessage({ tone: 'error', text: SAVE_FAILED })
    }
  }

  async function chosen(file: File | undefined) {
    if (!file) return
    setMessage(null)
    setPending(null)
    try {
      const json = await file.text()
      const r = checkBackup(json)
      if (r.ok) setPending(json)
      else setMessage({ tone: 'error', text: REFUSED[r.reason] })
    } catch {
      setMessage({ tone: 'error', text: REFUSED['bad-json'] })
    }
  }

  // The chosen file stays chosen after a failure, so Restore can be pressed again.
  const restore = async () => {
    const json = pending as string
    const failure = (e: unknown) => (e instanceof RestoreError && e.undone ? RESTORE_UNDONE : RESTORE_PARTIAL)
    const ok = await run('restore', failure, async (progress) => {
      const r = await importBackup(repo, json, progress)
      if (!r.ok) throw new Error(r.reason)
    })
    if (ok && alive.current) {
      setPending(null)
      setMessage({ tone: 'info', text: RESTORED })
    }
  }

  const wipe = async () => {
    const ok = await run('delete', DELETE_FAILED, (progress) => repo.wipe(progress))
    if (!ok) return
    if (alive.current) {
      setTyped('')
      setPreUpdate(null)
    }
    // After the work is released, so the lock on navigation does not turn this back.
    navigate('#/start')
  }

  return (
    <main className="page settings">
      <PageHeader title={SETTINGS} lede={LEDE} />

      {work && (
        <div className="stack-tight">
          <p>{workProgress(work.kind === 'restore', work.done, work.total)}</p>
          <p className="hint">{KEEP_OPEN}</p>
        </div>
      )}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}

      <Section title={APPEARANCE}>
        {prefs && (
          <>
            <div className="stack-tight">
              <p className="settings-label">{THEME}</p>
              <Segmented
                label={THEME}
                options={THEME_OPTIONS}
                value={prefs.theme ?? 'system'}
                onChange={(t: Theme) => void choose({ theme: t })}
              />
              <p className="hint">{THEME_HINT}</p>
            </div>
            <Switch
              title={SHOW_CHECKS}
              desc={SHOW_CHECKS_HINT}
              checked={prefs.showChecks}
              onChange={(on) => void choose({ showChecks: on })}
            />
          </>
        )}
      </Section>

      <Section title={TYPING}>
        {prefs && (
          <>
            <div className="stack-tight">
              <p className="settings-label">{SEND_WITH}</p>
              <Segmented<'enter' | 'ctrl-enter'>
                label={SEND_WITH}
                options={[
                  { id: 'enter', label: SEND_ENTER },
                  { id: 'ctrl-enter', label: SEND_CTRL_ENTER }
                ]}
                value={prefs.sendKey ?? 'enter'}
                onChange={(k) => void choose({ sendKey: k })}
              />
              <p className="hint">{SEND_WITH_HINT}</p>
            </div>
            <div className="stack-tight">
              <p className="settings-label">{COACH_REPLIES}</p>
              <p className="hint">{MODE_WORDS[mode]}</p>
            </div>
            <div className="stack-tight">
              <p className="settings-label">{HEAR}</p>
              <Segmented<'complete' | 'as-it-arrives'>
                label={HEAR}
                options={[
                  { id: 'complete', label: HEAR_COMPLETE },
                  { id: 'as-it-arrives', label: HEAR_AS_IT_ARRIVES }
                ]}
                value={prefs.hear ?? 'complete'}
                onChange={(h) => void choose({ hear: h })}
              />
              <p className="hint">{HEAR_HINT}</p>
            </div>
          </>
        )}
        <div className="row-start">
          <Button onClick={() => setKeymap(true)}>{SHOW_SHORTCUTS}</Button>
        </div>
        {keymap && (
          <KeyboardMap title={KEYMAP_TITLE} closeLabel={KEYMAP_CLOSE} items={KEYMAP} onClose={() => setKeymap(false)} />
        )}
      </Section>

      {/* Pace (#343, PRD 9.6): quieter mode and Take a break. Neither hides the support lines. */}
      <Section title={PACE}>
        {prefs && (
          <>
            <Switch
              title={QUIET_MODE}
              desc={QUIET_HINT}
              checked={!!prefs.quiet}
              onChange={(on) => void choose({ quiet: on })}
            />
            {canNotify && (
              <Switch
                title={NOTIFY}
                desc={NOTIFY_HINT}
                checked={!!prefs.notify && notifyState === 'granted'}
                onChange={(on) => void turnNotify(on)}
              />
            )}
            {canNotify && notifyState === 'denied' && <p className="hint">{NOTIFY_DENIED}</p>}
            <div className="stack-tight" ref={paceRef}>
              <p className="settings-label">{TAKE_A_BREAK}</p>
              {onBreak(prefs, localDay(today())) ? (
                <>
                  <p>{onBreakUntil(prefs.breakUntil!)}</p>
                  <div className="row-start">
                    <Button onClick={() => pace({ breakUntil: undefined, backFrom: localDay(today()) }, PICKED_UP)}>
                      {PICK_UP_AGAIN}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="row-start" role="group" aria-label={TAKE_A_BREAK}>
                  <Button onClick={() => pace({ breakUntil: localDay(today()) }, BREAK_STARTED)}>
                    {BREAK_FOR.day}
                  </Button>
                  <Button onClick={() => pace({ breakUntil: breakEnd(localDay(today()), 7) }, BREAK_STARTED)}>
                    {BREAK_FOR.week}
                  </Button>
                  <Button onClick={() => pace({ breakUntil: 'open' }, BREAK_STARTED)}>{BREAK_FOR.open}</Button>
                </div>
              )}
              <p className="hint">{BREAK_HINT}</p>
            </div>
          </>
        )}
      </Section>

      <section className="settings-section" aria-label={CONVERSATIONS} ref={convCard}>
        <Card title={CONVERSATIONS} titleAs="h2">
          {convs !== null && <p>{conversationCount(convs)}</p>}
          <h3>{WHAT_A_DELETE_KEEPS}</h3>
          <p className="hint">{CONVERSATIONS_KEEP}</p>
          <ul className="settings-lines" aria-label={WHAT_A_DELETE_KEEPS}>
            {DELETE_KEEPS_LIST.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <p className="hint">{EVERYTHING_REMOVES}</p>
          {!confirmAll ? (
            <div className="row-start">
              <Button data-focus="delete-all" disabled={busy || !convs} onClick={askDeleteAll}>
                {DELETE_ALL_CONVERSATIONS}
              </Button>
            </div>
          ) : (
            <div className="stack-tight" role="group" aria-label={DELETE_ALL_CONVERSATIONS}>
              <p>{deleteAllWarning(convs ?? 0)}</p>
              <div className="row-start">
                <Button variant="danger" disabled={busy} onClick={() => void deleteAll()}>
                  {deleteConversations(convs ?? 0)}
                </Button>
                <Button variant="ghost" data-focus="cancel-all" disabled={deletingAll} onClick={cancelDeleteAll}>
                  {CANCEL}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </section>

      <Section title={SUPPORT}>
        <p>{SUPPORT_LEAD}</p>
        <ul className="settings-lines">
          {supportResources.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="hint">{SUPPORT_ENGLISH_ONLY}</p>
      </Section>

      <Section title={YOUR_DATA} sectionRef={yourData}>
        <p className="hint">{BACKUP_HINT}</p>
        {nearFull && (
          <div className="settings-counts">
            <p className="hint">{NEAR_FULL_NOTE}</p>
            <ul>
              {SHARDED.map((k) => (
                <li key={k}>{itemCount(k, counts[k] ?? 0)}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="row-start">
          <Button disabled={busy} onClick={() => void exportNow()}>
            {EXPORT_BACKUP}
          </Button>
          <Button disabled={busy} onClick={() => pick.current?.click()}>
            {RESTORE_BACKUP}
          </Button>
          {preUpdate && (
            <Button disabled={busy} onClick={() => void downloadPreUpdate()}>
              {DOWNLOAD_PRE_UPDATE}
            </Button>
          )}
          <input
            ref={pick}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-label={BACKUP_FILE}
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void chosen(f)
            }}
          />
        </div>
        {pending !== null && (
          <div className="stack-tight" role="group" aria-label={RESTORE_BACKUP}>
            <p>{RESTORE_WARNING}</p>
            <p className="hint">{KEEP_OPEN}</p>
            <div className="row-start">
              <Button variant="danger" onClick={() => void restore()}>
                {RESTORE}
              </Button>
              <Button variant="ghost" onClick={() => setPending(null)}>
                {CANCEL}
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title={DELETE_EVERYTHING}>
        <p className="hint">
          {DELETE_HINT} {KEEP_OPEN}
        </p>
        <Field label={TYPE_DELETE} value={typed} onChange={setTyped} />
        <div className="row-start">
          <Button variant="danger" disabled={busy || typed !== 'DELETE'} onClick={() => void wipe()}>
            {DELETE_EVERYTHING}
          </Button>
        </div>
      </Section>

      <Section title={ABOUT_COACHES}>
        <p>{COACHES_NOT_PEOPLE}</p>
      </Section>

      <Section title={APP}>
        {install === 'available' && (
          <div className="row-start">
            <Button onClick={() => void requestInstall()}>{INSTALL}</Button>
          </div>
        )}
        {install === 'installed' && <p>{INSTALLED}</p>}
        {install === 'unavailable' && <p>{INSTALL_ELSEWHERE}</p>}
        {rt.kind === 'artifact' && !browser && <p>{NEEDS_APP}</p>}
        <p className="hint">{version(__APP_VERSION__)}</p>
      </Section>

      <Section title={FEEDBACK} sectionRef={feedback}>
        <FeedbackForm rt={rt} />
      </Section>

      <Section title={DIAGNOSTICS} sectionRef={diagnostics}>
        <p className="hint">{DIAGNOSTICS_LEAD}</p>
        {week && (
          <>
            <p>{callsThisWeek(week.calls)}</p>
            {week.failed.length > 0 && (
              <ul className="settings-lines">
                {week.failed.map((f) => (
                  <li key={`${f.code}:${f.reason ?? ''}`}>{couldNotFinish(f.count, f.code, f.reason)}</li>
                ))}
              </ul>
            )}
            {week.top.length > 0 && (
              <div className="stack-tight">
                <p className="settings-label">{MOST_SENT}</p>
                <ul className="settings-lines">
                  {week.top.map((t) => (
                    <li key={t.task}>{taskSent(t.task, t.bytes)}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        {replies && (
          <div className="stack-tight">
            <p className="settings-label">{CHAT_TURNS}</p>
            <ul className="settings-lines">
              {turnLines(replies).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="row-start">
          <Button disabled={!diag?.length} onClick={() => setPreview(diagnosticsJson(diag ?? []), COPY_DIAGNOSTICS)}>
            {COPY_DIAGNOSTICS}
          </Button>
          {replies && (
            <Button onClick={() => setPreview(turnSummaryJson(replies), COPY_TURN_SUMMARY)}>{COPY_TURN_SUMMARY}</Button>
          )}
          <Button disabled={!diag?.length} onClick={() => void clearDiagnostics()}>
            {CLEAR_DIAGNOSTICS}
          </Button>
        </div>
        {preview !== null && (
          <div className="stack-tight" role="group" aria-label={previewOf || COPY_DIAGNOSTICS} ref={previewRef}>
            <p>{DIAGNOSTICS_PREVIEW}</p>
            <p>{NO_TEXT_IN_IT}</p>
            <textarea
              className="settings-preview"
              readOnly
              rows={12}
              value={preview}
              aria-label={DIAGNOSTICS_PREVIEW}
            />
            <div className="row-start">
              <Button variant="primary" onClick={() => void copyDiagnostics()}>
                {COPY}
              </Button>
              <Button variant="ghost" onClick={() => setPreview(null)}>
                {CANCEL}
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title={PRIVACY_HEADING}>
        <p>{PRIVACY}</p>
        <p className="hint">{NEVER_SENT_LEAD}</p>
        <ul className="settings-lines" aria-label={NEVER_SENT_LEAD}>
          {NEVER_SENT_LIST.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <div className="row-start">
          <a href="#/permissions">{WHAT_IT_CAN_DO}</a>
          <a href="#/sample">{SEE_SAMPLE}</a>
        </div>
      </Section>
    </main>
  )
}
