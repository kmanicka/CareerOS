import { useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import {
  EDITABLE,
  arrange,
  layout,
  needConfirming,
  pageText,
  type ArrLine,
  type ArrSection
} from '../../export/resumeModel'
import type { Repo } from '../../model/repo'
import type { Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Redline, Tag, useToast } from '../../ui'
import { DownloadDrawer } from './DownloadDrawer'
import { LineEditor } from './LineEditor'
import { createResumeStore, type ResumeStore } from './resumeStore'
import './resume.css'
import { SaveError } from '../SaveError'
import type { LeftOut } from '../../ai/tasks/writeResume'

/** Profile with "Add by hand" open on these words (see router.ts). */
const addToProfileHref = (text: string) => `#/profile?add=${encodeURIComponent(text)}`
import { WRITING } from '../messages'
import {
  COMPARE,
  CONFIRM_BEFORE_SENDING,
  DOWNLOAD,
  HEADER_UNCONFIRMED,
  INTRO,
  NEED_FIT_FIRST,
  ORPHANS,
  TAILORED_RESUME,
  WRITE_AGAIN,
  WRITE_RESUME,
  droppedLines,
  ADD_TO_PROFILE,
  LEFT_OUT_INTRO,
  LEFT_REASONS,
  addToProfileLabel,
  leftOutTitle,
  LINE_MOVED,
  LINE_REMOVED,
  UNDO,
  unconfirmedCount,
  yourWordsCount
} from './copy'

function Lines({ store, section, lines }: { store: ResumeStore; section: ArrSection['section']; lines: ArrLine[] }) {
  const s = useStore(store)
  const toast = useToast()
  /** Changes the lines, then offers to put them back as they were. */
  const withUndo = async (message: string, fn: () => Promise<void>) => {
    const before = s.doc?.lines
    await fn()
    if (before && !store.getState().saveError) toast.show(message, { label: UNDO, run: () => void s.restore(before) })
  }
  return (
    <ul className="plain-list rlines">
      {lines.map((item, i) => (
        <LineEditor
          key={item.line.id}
          item={item}
          records={s.records}
          editable={EDITABLE.includes(section)}
          first={i === 0}
          last={i === lines.length - 1}
          busy={s.busy}
          onEdit={(text) => s.edit(item.line.id, text)}
          onRemove={() => void withUndo(LINE_REMOVED, () => s.remove(item.line.id))}
          onMove={(dir) => void withUndo(LINE_MOVED, () => s.move(item.line.id, dir))}
          onConfirm={(id) => void s.confirm(id)}
        />
      ))}
    </ul>
  )
}

/** Shown under the job when no fit has been read yet. The "Read the fit" button above it is the way forward. */
export function ResumeNeedsFit() {
  return (
    <section className="resume stack-tight" aria-label={TAILORED_RESUME}>
      <h2>{TAILORED_RESUME}</h2>
      <p>{NEED_FIT_FIRST}</p>
    </section>
  )
}

/** The tailored resume for one job: write it, check what it rests on, edit, compare versions, download. */
/** Lines Claude suggested that the check left out: each with why, and a way to add the fact when it is true. */
function LeftOutList({ left }: { left: LeftOut[] }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="stack-tight resume-left" aria-label={leftOutTitle(left.length)}>
      <Button variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {leftOutTitle(left.length)}
      </Button>
      {open && (
        <>
          <p className="hint">{LEFT_OUT_INTRO}</p>
          <ul className="plain-list">
            {left.map((l, i) => (
              <li key={i} className="stack-tight">
                <span>{l.text}</span>
                <span className="hint">{LEFT_REASONS[l.reason](l.term)}</span>
                {(l.reason === 'term' || l.reason === 'number' || l.reason === 'posting-word') && (
                  <a href={addToProfileHref(l.text)} aria-label={addToProfileLabel(l.text)}>
                    {ADD_TO_PROFILE}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export function ResumePanel({ repo, rt, target }: { repo: Repo; rt: Runtime; target: Target }) {
  const [store] = useState(() => createResumeStore(repo, rt, target.id))
  const s = useStore(store)
  const [compare, setCompare] = useState(false)
  const [download, setDownload] = useState(false)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const { doc, previous, records } = s
  const arranged = useMemo(() => (doc ? arrange(doc, records) : null), [doc, records])
  const page = useMemo(() => (doc ? layout(doc, records) : null), [doc, records])
  const before = useMemo(() => (previous ? pageText(layout(previous, records)) : ''), [previous, records])
  const toConfirm = useMemo(() => (doc ? needConfirming(doc, records) : 0), [doc, records])
  const yourWords = useMemo(() => {
    const bridges = new Set(records.filter((r) => r.kind === 'achievement' && r.bridgeOf).map((r) => r.id))
    return doc ? doc.lines.filter((l) => l.restsOn.some((id) => bridges.has(id))).length : 0
  }, [doc, records])

  if (!s.loaded) return null
  return (
    <section className="resume stack" aria-label={TAILORED_RESUME}>
      <h2>{TAILORED_RESUME}</h2>
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {s.notice && <Banner tone="error">{s.notice}</Banner>}

      {!doc || !arranged || !page ? (
        <div className="stack-tight">
          <p className="hint">{INTRO}</p>
          <div className="row-start">
            <Button variant="primary" disabled={s.busy} onClick={() => void s.build()}>
              {WRITE_RESUME}
            </Button>
            {s.busy && (
              <span className="hint" role="status">
                {WRITING}
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="row-start">
            <Button variant="primary" disabled={s.busy} onClick={() => setDownload(true)}>
              {DOWNLOAD}
            </Button>
            <Button disabled={s.busy} onClick={() => void s.build()}>
              {WRITE_AGAIN}
            </Button>
            {previous && (
              <Button variant="ghost" aria-expanded={compare} onClick={() => setCompare((c) => !c)}>
                {COMPARE}
              </Button>
            )}
            {s.busy && (
              <span className="hint" role="status">
                {WRITING}
              </span>
            )}
          </div>
          {toConfirm > 0 && <p className="resume-count">{unconfirmedCount(toConfirm)}</p>}
          {yourWords > 0 && <p className="hint">{yourWordsCount(yourWords)}</p>}
          {s.dropped !== null && s.dropped > 0 && <p className="hint">{droppedLines(s.dropped)}</p>}
          {s.left.length > 0 && <LeftOutList left={s.left} />}
          {compare && previous && <Redline before={before} after={pageText(page)} />}

          <div className="resume-doc">
            <p className="resume-name">{arranged.name}</p>
            {arranged.contact && <p className="resume-contact">{arranged.contact}</p>}
            {arranged.headerNeedsConfirm && (
              <p>
                <Tag tone="marker">{CONFIRM_BEFORE_SENDING}</Tag> <span className="hint">{HEADER_UNCONFIRMED}</span>
              </p>
            )}
            {arranged.sections.map((sec) => (
              <section key={sec.section} aria-label={sec.title} className="stack-tight">
                <h3>{sec.title}</h3>
                {sec.groups.map((g, i) => (
                  <div key={g.positionId ?? i} className="stack-tight">
                    {g.heading && (
                      <div className="rheading">
                        <h4>{g.heading}</h4>
                        {g.needsConfirm && <Tag tone="marker">{CONFIRM_BEFORE_SENDING}</Tag>}
                      </div>
                    )}
                    <Lines store={store} section={sec.section} lines={g.lines} />
                  </div>
                ))}
              </section>
            ))}
            {arranged.orphans.length > 0 && (
              <section aria-label={ORPHANS} className="stack-tight">
                <h3>{ORPHANS}</h3>
                <Lines store={store} section="experience" lines={arranged.orphans} />
              </section>
            )}
          </div>
        </>
      )}
      {download && doc && page && (
        <DownloadDrawer
          page={page}
          company={target.company}
          needConfirm={toConfirm}
          rt={rt}
          onClose={() => setDownload(false)}
        />
      )}
    </section>
  )
}
