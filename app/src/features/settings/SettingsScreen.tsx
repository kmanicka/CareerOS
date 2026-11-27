import { useEffect, useRef, useState } from 'react'
import { exportBackup, importBackup } from '../../model/backup'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { navigate } from '../../router'
import { Banner, Button, Field } from '../../ui'
import { SAVE_FAILED } from '../messages'
import './settings.css'

export const PRIVACY = 'Your data is kept in your own Claude account. What you add is sent to Claude to be read, as in any conversation.'
export const RESTORE_WARNING = 'Restoring replaces everything here with the backup.'
export const KEEP_OPEN = 'Keep this window open until it finishes.'
export const NEEDS_APP = 'Reading links and LinkedIn works when CareerOS is open inside the Claude app.'
const REFUSED = {
  'not-careeros': "That file isn't a CareerOS backup.",
  'newer-schema': 'That backup is from a newer version of CareerOS. Update the app first.',
  'bad-json': "That file couldn't be read."
} as const

type Work = { kind: 'restore' | 'delete'; done: number; total: number } | null

/** Backup, restore, delete everything, install, version and the privacy note. */
export function SettingsScreen({
  repo, rt, onBusy, today = () => new Date()
}: { repo: Repo; rt: Runtime; onBusy?: (busy: boolean) => void; today?: () => Date }) {
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [work, setWork] = useState<Work>(null)
  const [typed, setTyped] = useState('')
  const [install, setInstall] = useState<'available' | 'installed' | 'unavailable'>('unavailable')
  const [browser, setBrowser] = useState(true)
  const pick = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  useEffect(() => {
    void rt.install.state().then((s) => { if (alive.current) setInstall(s) }, () => {})
    void rt.browser.available().then((b) => { if (alive.current) setBrowser(b) }, () => {})
  }, [rt])

  const busy = work !== null

  async function run(kind: 'restore' | 'delete', job: (progress: (d: number, t: number) => void) => Promise<void>) {
    setMessage(null)
    setWork({ kind, done: 0, total: 0 })
    onBusy?.(true)
    try {
      await job((done, total) => { if (alive.current) setWork({ kind, done, total }) })
    } catch {
      if (alive.current) setMessage({ tone: 'error', text: SAVE_FAILED })
    } finally {
      if (alive.current) setWork(null)
      onBusy?.(false)
    }
  }

  async function exportNow() {
    setMessage(null)
    try {
      const name = `careeros-backup-${today().toISOString().slice(0, 10)}.json`
      const ok = await rt.files.save(name, await exportBackup(repo))
      setMessage(ok ? { tone: 'info', text: `Saved ${name}` } : { tone: 'error', text: "The backup didn't save. Try again." })
    } catch {
      setMessage({ tone: 'error', text: SAVE_FAILED })
    }
  }

  async function chosen(file: File | undefined) {
    if (!file) return
    setMessage(null)
    try {
      setPending(await file.text())
    } catch {
      setMessage({ tone: 'error', text: REFUSED['bad-json'] })
    }
  }

  const restore = () => {
    const json = pending as string
    setPending(null)
    return run('restore', async (progress) => {
      const r = await importBackup(repo, json, progress)
      if (alive.current) setMessage(r.ok ? { tone: 'info', text: 'Restored.' } : { tone: 'error', text: REFUSED[r.reason] })
    })
  }

  const wipe = async () => {
    await run('delete', (progress) => repo.wipe(progress))
    if (alive.current) setTyped('')
    // After the work is released, so the lock on navigation does not turn this back.
    navigate('#/start')
  }

  return (
    <main className="page settings">
      <h1>Settings</h1>

      {work && (
        <div className="head-block stack-tight">
          <p role="status">{work.kind === 'restore' ? 'Restoring…' : 'Deleting…'} {work.done} of {work.total}</p>
          <p className="hint">{KEEP_OPEN}</p>
        </div>
      )}
      {message && <div className="head-block"><Banner tone={message.tone}>{message.text}</Banner></div>}

      <section className="settings-section stack" aria-labelledby="set-data">
        <h2 id="set-data">Your data</h2>
        <p className="hint">A backup is one file with everything you have added. Keep it somewhere safe.</p>
        <div className="row-start">
          <Button disabled={busy} onClick={() => void exportNow()}>Export backup</Button>
          <Button disabled={busy} onClick={() => pick.current?.click()}>Restore backup</Button>
          <input
            ref={pick} type="file" className="sr-only" tabIndex={-1} aria-label="Backup file" accept=".json,application/json"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void chosen(f) }}
          />
        </div>
        {pending !== null && (
          <div className="stack-tight" role="group" aria-label="Restore backup">
            <p>{RESTORE_WARNING}</p>
            <p className="hint">{KEEP_OPEN}</p>
            <div className="row-start">
              <Button variant="danger" onClick={() => void restore()}>Restore</Button>
              <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </section>

      <section className="settings-section stack" aria-labelledby="set-delete">
        <h2 id="set-delete">Delete everything</h2>
        <p className="hint">This removes your resume facts, jobs, fit reads and resumes from here. Export a backup first if you might want them back. {KEEP_OPEN}</p>
        <Field label="Type DELETE to confirm" value={typed} onChange={setTyped} />
        <div className="row-start">
          <Button variant="danger" disabled={busy || typed !== 'DELETE'} onClick={() => void wipe()}>Delete everything</Button>
        </div>
      </section>

      <section className="settings-section stack" aria-labelledby="set-app">
        <h2 id="set-app">App</h2>
        {install === 'available' && <div className="row-start"><Button onClick={() => void rt.install.request()}>Install as an app</Button></div>}
        {install === 'installed' && <p>CareerOS is installed as an app.</p>}
        {rt.kind === 'artifact' && !browser && <p>{NEEDS_APP}</p>}
        <p className="hint">Version {__APP_VERSION__}</p>
      </section>

      <section className="settings-section stack" aria-labelledby="set-privacy">
        <h2 id="set-privacy">Privacy</h2>
        <p>{PRIVACY}</p>
      </section>
    </main>
  )
}
