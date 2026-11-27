import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Id, Rec } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Field, Redline, Tag, TextArea } from '../../ui'
import { KIND_LABEL, labelOf } from '../../domain/labels'
import { RECORD_GONE, REVIEW_WORDS, WRITING } from '../messages'
import { stillSupported, type Snapshot } from './edits'
import {
  ABOUT,
  CHANGED,
  CONFIRM,
  CONFIRM_BEFORE_USING,
  COPIED,
  COPY,
  COPY_FAILED,
  CURRENT_ABOUT,
  CURRENT_HEADLINE,
  DESCRIPTION_NOUN,
  EDITS_LIST,
  FOOTNOTE,
  GONE,
  HEADLINE,
  HEADLINE_NOUN,
  INTRO,
  LINKEDIN,
  NEED_LINKEDIN,
  NEED_TARGET,
  RESTS_ON,
  SAVE,
  SAVE_PASTED,
  WRITE_AGAIN,
  WRITE_EDITS,
  copyLabel,
  droppedEdits,
  positionName,
  proposedText
} from './copy'
import { createEditsStore, type EditsStore } from './editsStore'
import './linkedin.css'
import { SaveError } from '../SaveError'

const COPIED_FOR_MS = 2000

/** The field in plain words, and the text it has on LinkedIn now. Null when the snapshot has no such field any more. */
function describeField(field: string, snap: Snapshot): { name: string; current: string; noun: string } | null {
  if (field === 'headline') return { name: HEADLINE, current: snap.headline, noun: HEADLINE_NOUN }
  if (field === 'about') return { name: ABOUT, current: snap.about, noun: ABOUT }
  const id = field.replace(/^position:/, '')
  const p = snap.positions.find((x) => x.recordId === id)
  return p ? { name: positionName(p.title, p.organization), current: p.description, noun: DESCRIPTION_NOUN } : null
}

function Basis({
  ids,
  records,
  busy,
  onConfirm
}: {
  ids: Id[]
  records: Rec[]
  busy: boolean
  onConfirm: (id: Id) => void
}) {
  return (
    <ul className="plain-list li-basis" aria-label={RESTS_ON}>
      {ids.map((id) => {
        const r = records.find((x) => x.id === id)
        if (!r)
          return (
            <li key={id}>
              <span>{RECORD_GONE}</span>
            </li>
          )
        return (
          <li key={id}>
            <span>
              {KIND_LABEL[r.kind]}: {labelOf(r)}
            </span>{' '}
            <Tag>{REVIEW_WORDS[r.prov.review]}</Tag>
            {r.prov.review === 'unreviewed' && (
              <Button variant="ghost" disabled={busy} onClick={() => onConfirm(id)}>
                {CONFIRM}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One edit: the current text against the proposed, what it rests on, and a button that copies the proposed text. */
function EditRow({
  name,
  noun,
  current,
  proposed,
  restsOn,
  records,
  busy,
  supported,
  onConfirm
}: {
  supported: boolean
  name: string
  noun: string
  current: string
  proposed: string
  restsOn: Id[]
  records: Rec[]
  busy: boolean
  onConfirm: (id: Id) => void
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const needsConfirm = restsOn.some((id) => records.find((r) => r.id === id)?.prov.review !== 'confirmed')

  async function copy() {
    try {
      await navigator.clipboard.writeText(proposed)
    } catch {
      setCopied(false)
      setFailed(true)
      return
    }
    setFailed(false)
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), COPIED_FOR_MS)
  }

  return (
    <li className="li-edit stack-tight">
      <div className="li-edit-head">
        <h3>{name}</h3>
        {needsConfirm && <Tag tone="marker">{CONFIRM_BEFORE_USING}</Tag>}
      </div>
      <Redline before={current} after={proposed} />
      {!supported && <p className="problem">{GONE}</p>}
      <div className="li-edit-actions">
        <Button variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {RESTS_ON}
        </Button>
        <Button
          variant="primary"
          disabled={!supported}
          aria-label={copyLabel(copied, name)}
          onClick={() => void copy()}
        >
          {copied ? COPIED : COPY}
        </Button>
      </div>
      {open && <Basis ids={restsOn} records={records} busy={busy} onConfirm={onConfirm} />}
      {failed && (
        <div className="stack-tight">
          <p className="problem" role="alert">
            {COPY_FAILED}
          </p>
          <textarea
            className="textarea"
            readOnly
            rows={4}
            aria-label={proposedText(noun)}
            value={proposed}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}
    </li>
  )
}

function Paste({ busy, onSave }: { busy: boolean; onSave: (headline: string, about: string) => Promise<boolean> }) {
  const [headline, setHeadline] = useState('')
  const [about, setAbout] = useState('')
  return (
    <div className="stack-tight">
      <Field label={CURRENT_HEADLINE} value={headline} onChange={setHeadline} />
      <TextArea label={CURRENT_ABOUT} minRows={4} value={about} onChange={setAbout} />
      <div className="row-start">
        <Button
          aria-label={SAVE_PASTED}
          disabled={busy || (headline.trim() === '' && about.trim() === '')}
          onClick={() => void onSave(headline, about)}
        >
          {SAVE}
        </Button>
      </div>
    </div>
  )
}

/**
 * Proposed edits to the person's LinkedIn headline, About and position descriptions, each as a redline with a Copy button.
 * Nothing is written to LinkedIn: the person pastes the text there themselves.
 * `stamp` changes when the profile screen changes the records or imports a profile, so the panel reads them again.
 */
export function EditsPanel({
  repo,
  rt,
  stamp,
  onConfirmed
}: {
  repo: Repo
  rt: Runtime
  stamp?: string
  onConfirmed?: () => void
}) {
  const [store] = useState<EditsStore>(() => createEditsStore(repo, rt))
  const s = useStore(store)
  // The Profile screen around this panel says when saved data cannot be read; the panel just stays hidden.
  useEffect(() => {
    s.load().catch(() => {})
  }, [stamp]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.loaded) return null
  const { snapshot, edits } = s
  const changed = !!snapshot && (s.stale || (!!edits && edits.takenAt !== snapshot.takenAt))
  const rows =
    snapshot && edits
      ? edits.edits.flatMap((e) => {
          const d = describeField(e.field, snapshot)
          return d ? [{ e, d }] : []
        })
      : []
  const supported = snapshot && edits ? stillSupported(snapshot, edits.edits, s.records) : new Set<string>()
  const confirm = async (id: Id) => {
    await s.confirm(id)
    onConfirmed?.()
  }

  return (
    <section className="linkedin-edits stack-tight" aria-label={LINKEDIN}>
      <h2>{LINKEDIN}</h2>
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {s.notice && <Banner tone="error">{s.notice}</Banner>}

      {!snapshot ? (
        <>
          <p>{NEED_LINKEDIN}</p>
          <Paste busy={s.busy} onSave={s.savePasted} />
        </>
      ) : s.targets.length === 0 ? (
        <p>{NEED_TARGET}</p>
      ) : (
        <>
          <p className="hint">{INTRO}</p>
          <div className="row-start">
            <Button variant="primary" disabled={s.busy} onClick={() => void s.write()}>
              {edits || s.stale ? WRITE_AGAIN : WRITE_EDITS}
            </Button>
            {s.busy && (
              <span className="hint" role="status">
                {WRITING}
              </span>
            )}
          </div>
          {changed && <p className="hint">{CHANGED}</p>}
          {s.dropped !== null && s.dropped > 0 && <p className="hint">{droppedEdits(s.dropped)}</p>}
          {rows.length > 0 && (
            <>
              <ul className="plain-list li-edits" aria-label={EDITS_LIST}>
                {rows.map(({ e, d }) => (
                  <EditRow
                    key={e.field}
                    supported={supported.has(e.field)}
                    name={d.name}
                    noun={d.noun}
                    current={d.current}
                    proposed={e.proposed}
                    restsOn={e.restsOn}
                    records={s.records}
                    busy={s.busy}
                    onConfirm={(id) => void confirm(id)}
                  />
                ))}
              </ul>
              <p className="hint">{FOOTNOTE}</p>
            </>
          )}
        </>
      )}
    </section>
  )
}
