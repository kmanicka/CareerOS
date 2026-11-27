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
import { READING } from '../messages'
import { BACK_TO_JOBS, GO_TO_PROFILE, NO_REQUIREMENTS, PASTE_POSTING, READ_PASTED, READ_THE_FIT } from './copy'
import { createFitStore } from './fitStore'
import './fit.css'
import { SaveError } from '../SaveError'

const Back = () => (
  <a className="back-link" href="#/targets">
    {BACK_TO_JOBS}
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
        <TextArea label={PASTE_POSTING} minRows={5} value={text} onChange={setText} />
        <div className="row-start">
          <Button
            variant="primary"
            disabled={s.busy || text.trim() === ''}
            onClick={async () => {
              if (await s.pastePosting(text)) setText('')
            }}
          >
            {READ_PASTED}
          </Button>
          {s.busy && (
            <span className="hint" role="status">
              {READING}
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
            {GO_TO_PROFILE}
          </a>
        }
      />
    )
  } else if (!s.fit) {
    body = (
      <div className="stack">
        <div className="row-start">
          <Button variant="primary" disabled={s.busy} onClick={() => void s.read()}>
            {READ_THE_FIT}
          </Button>
          {s.busy && (
            <span className="hint" role="status">
              {READING}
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
          answers={s.answers}
          onAgain={() => void s.read()}
          onAnswer={(id, a) => void s.answer(id, a)}
          onForget={(key) => void s.forget(key)}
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
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {s.notice && <Banner tone="error">{s.notice}</Banner>}
      {body}
    </main>
  )
}
