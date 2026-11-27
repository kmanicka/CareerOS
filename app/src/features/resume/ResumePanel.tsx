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
import { Banner, Button, Redline, Tag } from '../../ui'
import { DownloadDrawer } from './DownloadDrawer'
import { LineEditor } from './LineEditor'
import { createResumeStore, type ResumeStore } from './resumeStore'
import './resume.css'
import { SaveError } from '../SaveError'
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
  unconfirmedCount
} from './copy'

function Lines({ store, section, lines }: { store: ResumeStore; section: ArrSection['section']; lines: ArrLine[] }) {
  const s = useStore(store)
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
          onRemove={() => void s.remove(item.line.id)}
          onMove={(dir) => void s.move(item.line.id, dir)}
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
          {s.dropped !== null && s.dropped > 0 && <p className="hint">{droppedLines(s.dropped)}</p>}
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
