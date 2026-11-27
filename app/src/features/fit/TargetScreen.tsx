import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, TextArea } from '../../ui'
import { titleOf } from '../../domain/targets'
import { ResumeNeedsFit, ResumePanel } from '../resume'
import { LoadFailed } from '../LoadFailed'
import { FitPanel } from './FitPanel'
import { NOT_FOUND, NO_PROFILE } from '../../domain/profile'
import { NO_REQUIREMENTS } from './fit'
import { createFitStore } from './fitStore'
import './fit.css'

const Back = () => (
  <a className="back-link" href="#/targets">
    Back to jobs
  </a>
)

/**
 * One job: the posting's requirements and the honest read of whether to apply.
 * `firstRun` is for the person who has just added their first job: the fit is read by itself, once.
 */
export function TargetScreen({
  repo,
  rt,
  targetId,
  firstRun = false
}: {
  repo: Repo
  rt: Runtime
  targetId: string
  firstRun?: boolean
}) {
  const [store] = useState(() => createFitStore(repo, rt, targetId))
  const s = useStore(store)
  const [text, setText] = useState('')
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const started = useRef(false)
  useEffect(() => {
    if (!firstRun || !s.loaded || started.current) return
    started.current = true
    if (s.target && s.target.requirements.length > 0 && s.records.length > 0 && !s.fit) void s.read()
  }, [firstRun, s.loaded]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.loaded) {
    return (
      <main className="page fit">
        {s.loadError && (
          <>
            <Back />
            <LoadFailed onRetry={() => void s.load()} />
          </>
        )}
      </main>
    )
  }
  const t = s.target
  if (!t) {
    return (
      <main className="page fit">
        <Back />
        <Empty title={NOT_FOUND} />
      </main>
    )
  }

  let body
  if (t.requirements.length === 0) {
    body = (
      <div className="stack">
        <p>{NO_REQUIREMENTS}</p>
        <TextArea label="Paste the posting text" minRows={5} value={text} onChange={setText} />
        <div className="row-start">
          <Button
            variant="primary"
            disabled={s.busy || text.trim() === ''}
            onClick={async () => {
              if (await s.pastePosting(text)) setText('')
            }}
          >
            Read pasted posting
          </Button>
          {s.busy && (
            <span className="hint" role="status">
              Claude is reading. This can take a minute.
            </span>
          )}
        </div>
      </div>
    )
  } else if (s.records.length === 0) {
    body = (
      <Empty
        title={NO_PROFILE}
        action={
          <a className="btn" href="#/profile">
            Go to your profile
          </a>
        }
      />
    )
  } else if (!s.fit) {
    body = (
      <div className="stack">
        <div className="row-start">
          <Button variant="primary" disabled={s.busy} onClick={() => void s.read()}>
            Read the fit
          </Button>
          {s.busy && (
            <span className="hint" role="status">
              Claude is reading. This can take a minute.
            </span>
          )}
        </div>
        <ResumeNeedsFit />
      </div>
    )
  } else {
    body = (
      <div className="stack">
        <FitPanel
          target={t}
          fit={s.fit}
          records={s.records}
          changed={s.changed}
          busy={s.busy}
          onAgain={() => void s.read()}
        />
        <ResumePanel key={s.fit.id} repo={repo} rt={rt} target={t} />
      </div>
    )
  }

  return (
    <main className="page fit">
      <Back />
      <h1>{titleOf(t)}</h1>
      {(t.location || t.pay) && <p className="lede">{[t.location, t.pay].filter(Boolean).join(' · ')}</p>}
      {s.saveError && (
        <div className="head-block row-start">
          <Banner tone="error">{s.saveError}</Banner>
          <Button variant="ghost" onClick={s.dismissSaveError}>
            Dismiss
          </Button>
        </div>
      )}
      {s.notice && <Banner tone="error">{s.notice}</Banner>}
      {body}
    </main>
  )
}
