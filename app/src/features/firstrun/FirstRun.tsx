import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { navigate, targetHash } from '../../router'
import { Banner, Button, Field, Stepper } from '../../ui'
import { LOAD_FAILED, SAVE_FAILED } from '../messages'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { AddSource, RecordEditor, createProfileStore } from '../profile'
import { AddTarget, createTargetsStore } from '../targets'
import { firstUndone, readProgress, resumeDone, skipSetup } from './steps'
import {
  ADD_BY_HAND,
  CONTINUE,
  LIMITS_LABEL,
  SET_UP_LATER,
  SKIP_FOR_NOW,
  STEPS,
  TAKES_TEN_MINUTES,
  BUILT_FOR,
  WANTS_LABEL
} from './copy'
import './firstrun.css'

function DirectionStep({ repo, onDone }: { repo: Repo; onDone: () => void }) {
  const [wants, setWants] = useState('')
  const [limits, setLimits] = useState('')
  const [error, setError] = useState(false)
  const save = async (skipped: boolean) => {
    try {
      await repo.setDirection(
        skipped
          ? { wants: '', limits: '', skipped: true }
          : { wants: wants.trim(), limits: limits.trim(), skipped: false }
      )
      onDone()
    } catch {
      setError(true)
    }
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (wants.trim() || limits.trim()) void save(false)
      }}
    >
      <Field label={WANTS_LABEL} value={wants} onChange={setWants} />
      <Field label={LIMITS_LABEL} value={limits} onChange={setLimits} />
      {error && <Banner tone="error">{SAVE_FAILED}</Banner>}
      <div className="row-start">
        <Button type="submit" variant="primary" disabled={wants.trim() === '' && limits.trim() === ''}>
          {CONTINUE}
        </Button>
        <Button variant="ghost" onClick={() => void save(true)}>
          {SKIP_FOR_NOW}
        </Button>
      </div>
    </form>
  )
}

function ResumeStep({ repo, rt, onDone }: { repo: Repo; rt: Runtime; onDone: () => void }) {
  const [store] = useState(() => createProfileStore(repo, rt))
  const s = useStore(store)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // A read moves on by itself, unless some of Claude's suggestions were left out: then the person sees how many and can add them by hand.
  const then = async (read: Promise<boolean>) => {
    if ((await read) && store.getState().dropped === 0) onDone()
    return false
  }
  const positions = s.records
    .filter((r) => r.kind === 'position' && r.prov.review !== 'rejected')
    .map((p) => ({ id: p.id, label: p.kind === 'position' ? `${p.title}, ${p.organization}` : '' }))
  const done = resumeDone(s.sources, s.records)
  return (
    <div className="stack">
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      {s.saveError && <Banner tone="error">{s.saveError}</Banner>}
      <AddSource
        busy={s.busy}
        notice={s.notice}
        progress={s.progress}
        onFile={(f) => void then(s.addFile(f))}
        onText={async (t) => {
          await then(s.addText(t))
          return false
        }}
        onLink={async (u) => {
          await then(s.addLink(u))
          return false
        }}
        onPage={async (t) => {
          await then(s.addPage(t))
          return false
        }}
        onCancel={s.cancelImport}
        links={false}
      />
      {s.summary && s.dropped > 0 && <Banner>{s.summary}</Banner>}
      {s.handOpen ? (
        <section aria-label={ADD_BY_HAND} className="stack">
          <h2 className="type-serif">{ADD_BY_HAND}</h2>
          <RecordEditor
            kinds={['position', 'skill', 'education', 'credential', 'person', 'achievement', 'link']}
            positions={positions}
            onCancel={() => s.setHandOpen(false)}
            onSave={(k, v) => void s.save(k, v)}
          />
        </section>
      ) : (
        <div className="row-start">
          <Button onClick={() => s.setHandOpen(true)}>{ADD_BY_HAND}</Button>
        </div>
      )}
      <div className="row-start">
        <Button variant="primary" disabled={!done || s.busy} onClick={onDone}>
          {CONTINUE}
        </Button>
      </div>
    </div>
  )
}

function JobStep({ repo, rt, onAdded }: { repo: Repo; rt: Runtime; onAdded: (id: string) => void }) {
  const [store] = useState(() => createTargetsStore(repo, rt))
  const s = useStore(store)
  const browser = useBrowser(rt)
  const [loadError, setLoadError] = useState(false)
  const added = async (read: () => Promise<boolean>) => {
    try {
      setLoadError(false)
      const before = new Set((await repo.targets.all()).map((t) => t.id))
      const ok = await read()
      if (!ok) return false
      const fresh = (await repo.targets.all())
        .filter((t) => !before.has(t.id))
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt))[0]
      if (fresh) onAdded(fresh.id)
      return true
    } catch {
      setLoadError(true)
      return false
    }
  }
  return (
    <div className="stack">
      {s.saveError && <Banner tone="error">{s.saveError}</Banner>}
      {loadError && <Banner tone="error">{LOAD_FAILED}</Banner>}
      <AddTarget
        busy={s.busy}
        reading={s.reading}
        notice={s.notice}
        pending={s.pending}
        browser={browser}
        onLink={(u) => added(() => s.addLink(u))}
        onText={(t) => added(() => s.addText(t))}
        onDetails={(c, r) => added(() => s.saveDetails(c, r))}
        onCancelDetails={s.cancelDetails}
      />
    </div>
  )
}

/** Nothing to a fit read and a tailored resume, in three steps. Progress comes from the data, so leaving and coming back resumes. */
export function FirstRun({ repo, rt, onAdded }: { repo: Repo; rt: Runtime; onAdded?: (targetId: string) => void }) {
  const [step, setStep] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const settled = useRef(false)

  const where = async () => {
    try {
      const next = firstUndone(await readProgress(repo))
      setLoadError(false)
      if (next === 3) navigate('#/today')
      else setStep(next)
    } catch {
      setLoadError(true)
    }
  }
  useEffect(() => {
    void where()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (step === null) return
    if (settled.current) heading.current?.focus()
    settled.current = true
  }, [step])

  const skip = async () => {
    try {
      await skipSetup(repo)
      navigate('#/today')
    } catch {
      setError(true)
    }
  }
  const finish = (id: string) => {
    onAdded?.(id)
    navigate(targetHash(id))
  }

  if (step === null)
    return <main className="page firstrun">{loadError && <LoadFailed onRetry={() => void where()} />}</main>
  return (
    <main className="page firstrun">
      <Stepper steps={STEPS} current={step} />
      <p className="hint firstrun-note">{TAKES_TEN_MINUTES}</p>
      <h1 ref={heading} tabIndex={-1}>
        {STEPS[step]}
      </h1>
      {error && <Banner tone="error">{SAVE_FAILED}</Banner>}
      {loadError && <LoadFailed onRetry={() => void where()} />}
      {step === 0 && <p className="hint">{BUILT_FOR}</p>}
      {step === 0 && <DirectionStep repo={repo} onDone={() => void where()} />}
      {step === 1 && <ResumeStep key="resume" repo={repo} rt={rt} onDone={() => void where()} />}
      {step === 2 && <JobStep key="job" repo={repo} rt={rt} onAdded={finish} />}
      <p className="firstrun-skip">
        <button type="button" className="quiet-link" onClick={() => void skip()}>
          {SET_UP_LATER}
        </button>
      </p>
    </main>
  )
}
