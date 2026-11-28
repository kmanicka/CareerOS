import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Position, Rec } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, Entry, EntryList, useToast } from '../../ui'
import { labelOf, titleOf } from '../../domain/labels'
import { EditsPanel } from '../linkedin'
import { AnswersPanel } from '../fit'
import { AddSource } from './AddSource'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { RecordEditor } from './RecordEditor'
import { RecordRow } from './RecordRow'
import { bulkConfirmable, reworded } from './review'
import { createProfileStore } from './profileStore'
import type { Kind } from './recordFields'
import {
  ADD_BY_HAND,
  CREDENTIALS,
  EDUCATION,
  EXPERIENCE,
  INTRO,
  LINKS,
  NOTHING_YET,
  NOTHING_YET_HINT,
  NOT_TIED,
  PERSON,
  PROFILE,
  SKILLS,
  SHOW_LEFT_OUT,
  BRING_BACK,
  REJECTED_HINT,
  UNDO,
  bringBackLabel,
  confirmedToast,
  rejectedList,
  rejectedToast,
  addByHandLabel,
  confirmAll,
  confirmAllFromSource,
  rewordedOneByOne,
  toConfirm as toConfirmLabel
} from './copy'
import './profile.css'
import { SaveError } from '../SaveError'

const newestFirst = (a: Position, b: Position) =>
  (b.start ?? '').localeCompare(a.start ?? '') || (a.end === 'present' ? -1 : 0) - (b.end === 'present' ? -1 : 0)

function Section({
  title,
  recs,
  onConfirmAll,
  children
}: {
  title: string
  recs: Rec[]
  onConfirmAll: (ids: string[]) => void
  children: ReactNode
}) {
  // "Confirm all" sits below the facts, so they are seen first, and never confirms a fact Claude reworded.
  const bulk = bulkConfirmable(recs).map((r) => r.id)
  const oneByOne = reworded(recs).length
  return (
    <section className="profile-section" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
      </div>
      {children}
      {(bulk.length > 0 || oneByOne > 0) && (
        <div className="section-foot">
          {bulk.length > 0 && (
            <Button variant="ghost" onClick={() => onConfirmAll(bulk)}>
              {confirmAll(bulk.length)}
            </Button>
          )}
          {oneByOne > 0 && <span className="hint">{rewordedOneByOne(oneByOne)}</span>}
        </div>
      )}
    </section>
  )
}

export function ProfileScreen({
  repo,
  rt,
  pause,
  add,
  bridge
}: {
  repo: Repo
  rt: Runtime
  pause?: () => Promise<void>
  /** Open "Add by hand" on an achievement in these words. */
  add?: string
  /** Open "Describe in your own words" on this record, for this job requirement (from a fit read). */
  bridge?: { id: string; for?: string }
}) {
  const [store] = useState(() => createProfileStore(repo, rt, { pause }))
  // Words to start "Add by hand" with: from a resume line or a fact the checks left out.
  const [prefill, setPrefill] = useState(add)
  const [showLeft, setShowLeft] = useState(false)
  const [showRejected, setShowRejected] = useState(false)
  const toast = useToast()
  /** Confirms records, then offers to undo: each goes back to the review it had. */
  const confirmWithUndo = async (ids: string[]) => {
    const prev = ids.flatMap((id) => {
      const r = s.records.find((x) => x.id === id)
      return r ? [{ id, review: r.prov.review }] : []
    })
    const one = ids.length === 1 ? s.records.find((x) => x.id === ids[0]) : undefined
    if (await s.confirm(ids))
      toast.show(confirmedToast(ids.length, one && labelOf(one)), { label: UNDO, run: () => void s.restore(prev) })
  }
  const rejectWithUndo = async (r: Rec) => {
    if (await s.reject(r.id))
      toast.show(rejectedToast(labelOf(r)), {
        label: UNDO,
        run: () => void s.restore([{ id: r.id, review: r.prov.review }])
      })
  }
  const s = useStore(store)
  const browser = useBrowser(rt)
  const handButton = useRef<HTMLButtonElement>(null)
  // Closing "Add by hand" returns focus to the button that opened it.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !s.handOpen) requestAnimationFrame(() => handButton.current?.focus())
    wasOpen.current = s.handOpen
  }, [s.handOpen])
  useEffect(() => {
    void s.load()
    if (add) s.setHandOpen(true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = s.records.filter((r) => r.prov.review !== 'rejected')
  const rejected = s.records.filter((r) => r.prov.review === 'rejected')
  const of = <K extends Kind>(k: K) => visible.filter((r): r is Extract<Rec, { kind: K }> => r.kind === k)
  const people = of('person')
  const positions = of('position').sort(newestFirst)
  const achievements = of('achievement')
  const sourceOf = (r: Rec) => s.sources.find((x) => x.id === r.prov.sourceId)
  const choices = positions.map((p) => ({ id: p.id, label: `${p.title}, ${p.organization}` }))
  const kinds: Kind[] = [
    'position',
    'education',
    'credential',
    'skill',
    'link',
    'achievement',
    ...(people.length ? [] : ['person' as const])
  ]
  const row = (r: Rec) => (
    <RecordRow
      key={r.id}
      rec={r}
      source={sourceOf(r)}
      positions={choices}
      busy={s.busy}
      onConfirm={() => void confirmWithUndo([r.id])}
      onReject={() => void rejectWithUndo(r)}
      onSave={(k, v) => s.save(k, v, r.id)}
      original={r.kind === 'achievement' && r.bridgeOf ? s.records.find((x) => x.id === r.bridgeOf) : undefined}
      startBridge={bridge?.id === r.id ? (bridge.for ?? true) : undefined}
      onBridge={(text) => s.bridge(r.id, text)}
      onPlainTitle={(text) => s.plainTitle(r.id, text)}
    />
  )
  const group = (title: string, recs: Rec[], body: ReactNode = <EntryList>{recs.map(row)}</EntryList>) =>
    recs.length > 0 && (
      <Section title={title} recs={recs} onConfirmAll={(ids) => void confirmWithUndo(ids)}>
        {body}
      </Section>
    )

  const positionIds = new Set(positions.map((p) => p.id))
  const loose = achievements.filter((a) => !a.positionId || !positionIds.has(a.positionId))
  const experience = [...positions, ...achievements]
  const toConfirm = s.sources
    .map((src) => ({
      src,
      ids: bulkConfirmable(visible.filter((r) => r.prov.sourceId === src.id)).map((r) => r.id),
      n: visible.filter((r) => r.prov.sourceId === src.id && r.prov.review === 'unreviewed').length
    }))
    .filter((x) => x.ids.length > 0)

  return (
    <main className="page profile">
      <h1>{PROFILE}</h1>
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <p className="lede">{INTRO}</p>

      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <AddSource
        busy={s.busy}
        notice={s.notice}
        progress={s.progress}
        browser={browser}
        onFile={(f) => void s.addFile(f)}
        onText={s.addText}
        onLink={s.addLink}
        onPage={s.addPage}
        onCancel={s.cancelImport}
      />
      {s.summary && (
        <div className="head-block">
          <Banner>{s.summary}</Banner>
          {s.leftOut.length > 0 && (
            <div className="stack-tight left-out">
              <Button variant="ghost" aria-expanded={showLeft} onClick={() => setShowLeft((v) => !v)}>
                {SHOW_LEFT_OUT}
              </Button>
              {showLeft && (
                <ul className="plain-list">
                  {s.leftOut.map((words, i) => (
                    <li key={i}>
                      <span>{words}</span>{' '}
                      <Button
                        variant="ghost"
                        aria-label={addByHandLabel(words)}
                        onClick={() => {
                          setPrefill(words)
                          s.setHandOpen(true)
                        }}
                      >
                        {ADD_BY_HAND}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <div className="head-block">
        {s.handOpen ? (
          <section aria-label={ADD_BY_HAND}>
            <h2 className="type-serif">{ADD_BY_HAND}</h2>
            <RecordEditor
              key={prefill ?? ''}
              kinds={prefill ? ['achievement', ...kinds.filter((k) => k !== 'achievement')] : kinds}
              initial={prefill ? { text: prefill } : undefined}
              positions={choices}
              onCancel={() => s.setHandOpen(false)}
              onSave={(k, v) => void s.save(k, v)}
            />
          </section>
        ) : (
          <Button ref={handButton} onClick={() => s.setHandOpen(true)}>
            {ADD_BY_HAND}
          </Button>
        )}
      </div>

      {s.loaded && visible.length === 0 && !s.handOpen && <Empty title={NOTHING_YET}>{NOTHING_YET_HINT}</Empty>}

      {group(PERSON, people)}
      {group(
        EXPERIENCE,
        experience,
        <>
          <EntryList>
            {positions.map((p) => (
              <div key={p.id}>
                {row(p)}
                {achievements.some((a) => a.positionId === p.id) && (
                  <div className="achievements">{achievements.filter((a) => a.positionId === p.id).map(row)}</div>
                )}
              </div>
            ))}
          </EntryList>
          {loose.length > 0 && (
            <>
              <div className="removed-head">{NOT_TIED}</div>
              <EntryList>{loose.map(row)}</EntryList>
            </>
          )}
        </>
      )}
      {group(EDUCATION, of('education'))}
      {group(CREDENTIALS, of('credential'))}
      {group(SKILLS, of('skill'))}
      {group(LINKS, of('link'))}
      {rejected.length > 0 && (
        <section className="profile-section" aria-label={rejectedList(rejected.length)}>
          <Button variant="ghost" aria-expanded={showRejected} onClick={() => setShowRejected((v) => !v)}>
            {rejectedList(rejected.length)}
          </Button>
          {showRejected && (
            <>
              <p className="hint">{REJECTED_HINT}</p>
              <EntryList>
                {rejected.map((r) => (
                  <Entry
                    key={r.id}
                    title={titleOf(r)}
                    aside={
                      <Button
                        aria-label={bringBackLabel(labelOf(r))}
                        disabled={s.busy}
                        onClick={() => void s.restore([{ id: r.id, review: 'unreviewed' }])}
                      >
                        {BRING_BACK}
                      </Button>
                    }
                  />
                ))}
              </EntryList>
            </>
          )}
        </section>
      )}
      <AnswersPanel repo={repo} />
      {toConfirm.map(({ src, ids, n }) => (
        <div className="source-row" key={src.id}>
          <span>{toConfirmLabel(src.name, n)}</span>
          <Button onClick={() => void confirmWithUndo(ids)}>{confirmAllFromSource(ids.length)}</Button>
        </div>
      ))}
      <EditsPanel
        repo={repo}
        rt={rt}
        onConfirmed={() => void s.load()}
        stamp={`${s.sources
          .filter((x) => x.kind === 'linkedin')
          .map((x) => x.id)
          .join(',')}|${s.records.map((r) => `${r.id}:${r.prov.review}`).join(',')}`}
      />
    </main>
  )
}
