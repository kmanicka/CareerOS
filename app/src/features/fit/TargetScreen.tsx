import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, TextArea } from '../../ui'
import { titleOf } from '../../domain/targets'
import { ResumeNeedsFit, ResumePanel } from '../resume'
import { LoadFailed } from '../LoadFailed'
import { FitPanel } from './FitPanel'
import { DealBreakersPanel } from './DealBreakers'
import { jobVerdict } from '../../domain/dealBreakers'
import { SKIP_LINE, VERDICT_WORDS, dealBreakerReason } from '../messages'
import { NOT_FOUND, NO_PROFILE } from '../../domain/profile'
import { READING } from '../messages'
import { BACK_TO_JOBS, GO_TO_PROFILE, NO_REQUIREMENTS, PASTE_POSTING, READ_PASTED, READ_THE_FIT, VERDICT } from './copy'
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
  firstRun = false,
  inPanel = false
}: {
  repo: Repo
  rt: Runtime
  targetId: string
  firstRun?: boolean
  /** Shown in the side panel from a conversation: the panel has the title, and the page has its own main landmark. */
  inPanel?: boolean
}) {
  const [store] = useState(() => createFitStore(repo, rt, targetId))
  const s = useStore(store)
  const [text, setText] = useState('')
  const [today] = useState(() => new Date())
  const Frame = inPanel ? 'div' : 'main'
  const back = inPanel ? null : <Back />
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
      <Frame className="page fit">
        {s.loadError && (
          <>
            {back}
            <LoadFailed onRetry={() => void s.load()} />
          </>
        )}
      </Frame>
    )
  }
  const t = s.target
  if (!t) {
    return (
      <Frame className="page fit">
        {back}
        <Empty title={NOT_FOUND} />
      </Frame>
    )
  }

  // The one verdict, as the conversation shows it: deal-breakers first, then the latest read.
  const v = jobVerdict(t, s.fit, s.records, s.answers, s.direction, today)
  const dealBreakersPanel = (
    <DealBreakersPanel
      v={v}
      company={t.company}
      busy={s.busy}
      onAnswer={(d, a) => void s.answerDealBreaker(d, a)}
      onForget={(key) => void s.forget(key)}
    />
  )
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
          {s.reading && <span className="hint">{READING}</span>}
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
    // A failed deal-breaker is a Skip without asking Claude; an unknown one is answered before the fit is read.
    body = (
      <div className="stack">
        {dealBreakersPanel}
        {v.failed ? (
          <section className="verdict stack-tight" aria-label={VERDICT}>
            <h2 className="verdict-word">{VERDICT_WORDS.skip}</h2>
            <p className="verdict-skip">{SKIP_LINE}</p>
            <p className="verdict-reason">{dealBreakerReason(v.failed)}</p>
          </section>
        ) : (
          !v.unknown && (
            <div className="row-start">
              <Button variant="primary" disabled={s.busy} onClick={() => void s.read()}>
                {READ_THE_FIT}
              </Button>
              {s.reading && <span className="hint">{READING}</span>}
            </div>
          )
        )}
        <ResumeNeedsFit />
      </div>
    )
  } else {
    body = (
      <div className="stack">
        {dealBreakersPanel}
        <FitPanel
          target={t}
          fit={s.fit}
          records={s.records}
          changed={s.changed}
          busy={s.busy}
          reading={s.reading}
          answers={s.answers}
          v={v}
          onAgain={() => void s.read()}
          onAnswer={(id, a) => void s.answer(id, a)}
          onForget={(key) => void s.forget(key)}
        />
        <ResumePanel key={s.fit.id} repo={repo} rt={rt} target={t} />
      </div>
    )
  }

  return (
    <Frame className={`page fit${inPanel ? ' is-panel' : ''}`}>
      {back}
      {!inPanel && <h1>{titleOf(t)}</h1>}
      {(t.location || t.pay) && <p className="lede">{[t.location, t.pay].filter(Boolean).join(' · ')}</p>}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {s.notice && <Banner tone="error">{s.notice}</Banner>}
      {body}
    </Frame>
  )
}
