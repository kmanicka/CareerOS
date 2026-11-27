import { useEffect, useRef, useState } from 'react'
import { checkBackup, exportBackup, importBackup } from '../../model/backup'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { navigate } from '../../router'
import { Banner, Button, Field } from '../../ui'
import { SAVE_FAILED } from '../messages'
import {
  APP,
  BACKUP_FILE,
  BACKUP_HINT,
  BACKUP_NOT_SAVED,
  CANCEL,
  DELETE_EVERYTHING,
  DELETE_FAILED,
  DELETE_HINT,
  EXPORT_BACKUP,
  INSTALL,
  INSTALLED,
  INSTALL_ELSEWHERE,
  KEEP_OPEN,
  NEEDS_APP,
  PRIVACY,
  PRIVACY_HEADING,
  REFUSED,
  RESTORE,
  RESTORED,
  RESTORE_BACKUP,
  RESTORE_PARTIAL,
  RESTORE_WARNING,
  SETTINGS,
  TYPE_DELETE,
  YOUR_DATA,
  savedAs,
  version,
  workProgress
} from './copy'
import './settings.css'

type Work = { kind: 'restore' | 'delete'; done: number; total: number } | null

/** Backup, restore, delete everything, install, version and the privacy note. */
export function SettingsScreen({
  repo,
  rt,
  onBusy,
  today = () => new Date()
}: {
  repo: Repo
  rt: Runtime
  onBusy?: (busy: boolean) => void
  today?: () => Date
}) {
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [work, setWork] = useState<Work>(null)
  const [typed, setTyped] = useState('')
  const [install, setInstall] = useState<'available' | 'installed' | 'unavailable'>('unavailable')
  const [browser, setBrowser] = useState(true)
  const pick = useRef<HTMLInputElement>(null)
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
  }, [rt])

  const busy = work !== null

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
    failure: string,
    job: (progress: (d: number, t: number) => void) => Promise<void>
  ): Promise<boolean> {
    setMessage(null)
    setWork({ kind, done: 0, total: 0 })
    onBusy?.(true)
    let ok = false
    try {
      await job((done, total) => {
        if (alive.current) setWork({ kind, done, total })
      })
      ok = true
    } catch {
      if (alive.current) setMessage({ tone: 'error', text: failure })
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
    const ok = await run('restore', RESTORE_PARTIAL, async (progress) => {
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
    if (alive.current) setTyped('')
    // After the work is released, so the lock on navigation does not turn this back.
    navigate('#/start')
  }

  return (
    <main className="page settings">
      <h1>{SETTINGS}</h1>

      {work && (
        <div className="head-block stack-tight">
          <p role="status">{workProgress(work.kind === 'restore', work.done, work.total)}</p>
          <p className="hint">{KEEP_OPEN}</p>
        </div>
      )}
      {message && (
        <div className="head-block">
          <Banner tone={message.tone}>{message.text}</Banner>
        </div>
      )}

      <section className="settings-section stack" aria-labelledby="set-data">
        <h2 id="set-data">{YOUR_DATA}</h2>
        <p className="hint">{BACKUP_HINT}</p>
        <div className="row-start">
          <Button disabled={busy} onClick={() => void exportNow()}>
            {EXPORT_BACKUP}
          </Button>
          <Button disabled={busy} onClick={() => pick.current?.click()}>
            {RESTORE_BACKUP}
          </Button>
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
      </section>

      <section className="settings-section stack" aria-labelledby="set-delete">
        <h2 id="set-delete">{DELETE_EVERYTHING}</h2>
        <p className="hint">
          {DELETE_HINT} {KEEP_OPEN}
        </p>
        <Field label={TYPE_DELETE} value={typed} onChange={setTyped} />
        <div className="row-start">
          <Button variant="danger" disabled={busy || typed !== 'DELETE'} onClick={() => void wipe()}>
            {DELETE_EVERYTHING}
          </Button>
        </div>
      </section>

      <section className="settings-section stack" aria-labelledby="set-app">
        <h2 id="set-app">{APP}</h2>
        {install === 'available' && (
          <div className="row-start">
            <Button onClick={() => void requestInstall()}>{INSTALL}</Button>
          </div>
        )}
        {install === 'installed' && <p>{INSTALLED}</p>}
        {install === 'unavailable' && <p>{INSTALL_ELSEWHERE}</p>}
        {rt.kind === 'artifact' && !browser && <p>{NEEDS_APP}</p>}
        <p className="hint">{version(__APP_VERSION__)}</p>
      </section>

      <section className="settings-section stack" aria-labelledby="set-privacy">
        <h2 id="set-privacy">{PRIVACY_HEADING}</h2>
        <p>{PRIVACY}</p>
      </section>
    </main>
  )
}
