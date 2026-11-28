import { useState } from 'react'
import type { FitRead, Rec, Requirement, Target } from '../../model/types'
import { Button, Tag } from '../../ui'
import { KIND_LABEL, labelOf } from '../../domain/labels'
import { READING, REVIEW_WORDS } from '../messages'
import { groupRequirements } from './fit'
import {
  HIDE_SUPPORTS,
  PROFILE_CHANGED,
  READ_AGAIN,
  RESULT_LABELS,
  SHOW_SUPPORTS,
  STANDARD_WORDING,
  VERDICT,
  VERDICT_WORDS,
  WORK_ON_THESE,
  claudesRead,
  readOn,
  recordsBehind,
  whatSupports
} from './copy'

type Item = FitRead['items'][number]

function Supports({ req, item, records }: { req: Requirement; item: Item; records: Rec[] }) {
  const [open, setOpen] = useState(false)
  const mine = item.recordIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is Rec => !!r && r.prov.review !== 'rejected')
  if (mine.length === 0) return null
  return (
    <div className="stack-tight">
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-label={whatSupports(req.text)}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? HIDE_SUPPORTS : SHOW_SUPPORTS}
      </Button>
      {open && (
        <ul className="plain-list" aria-label={recordsBehind(req.text)}>
          {mine.map((r) => (
            <li key={r.id} className="fit-support">
              <span>
                {KIND_LABEL[r.kind]}: {labelOf(r)}
              </span>{' '}
              <Tag>{REVIEW_WORDS[r.prov.review]}</Tag>
              {r.prov.quote && <blockquote className="fit-quote">{r.prov.quote}</blockquote>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Line({ req, item, records }: { req: Requirement; item: Item | undefined; records: Rec[] }) {
  return (
    <li className="fit-line">
      <div className="fit-line-head">
        <span>{req.text}</span>
        {item && <Tag>{RESULT_LABELS[item.result]}</Tag>}
      </div>
      {item?.note && <p className="hint">{item.note}</p>}
      {item && <Supports req={req} item={item} records={records} />}
    </li>
  )
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })

/** The latest fit read: the answer in words, the work to do, and what each requirement rests on. */
export function FitPanel({
  target,
  fit,
  records,
  changed,
  busy,
  onAgain
}: {
  target: Target
  fit: FitRead
  records: Rec[]
  changed: boolean
  busy: boolean
  onAgain: () => void
}) {
  const [showStandard, setShowStandard] = useState(false)
  const { groups, boilerplate } = groupRequirements(target.requirements)
  const item = (id: string) => fit.items.find((i) => i.requirementId === id)
  const gaps = fit.gaps
    .map((id) => target.requirements.find((r) => r.id === id))
    .filter((r): r is Requirement => !!r && r.tier !== 'boilerplate')

  return (
    <div className="stack fit-panel">
      <section className="verdict" aria-label={VERDICT}>
        <h2 className="verdict-word">{VERDICT_WORDS[fit.verdict]}</h2>
        <p className="verdict-reason">{fit.reason}</p>
        {target.tierSetBy === 'person' && <p className="hint">{claudesRead(fit.reason)}</p>}
        <div className="row-start">
          <span className="hint">{readOn(dateOf(fit.createdAt))}</span>
          <Button disabled={busy} onClick={onAgain}>
            {READ_AGAIN}
          </Button>
        </div>
        {busy && (
          <span className="hint" role="status">
            {READING}
          </span>
        )}
        {changed && <p className="hint">{PROFILE_CHANGED}</p>}
      </section>

      {gaps.length > 0 && (
        <section aria-label={WORK_ON_THESE} className="stack-tight">
          <h2>{WORK_ON_THESE}</h2>
          <ul className="plain-list">
            {gaps.map((g) => {
              const it = item(g.id)
              return (
                <li key={g.id}>
                  <span>{g.text}</span> {it && <Tag>{RESULT_LABELS[it.result]}</Tag>}
                  {it?.note && <p className="hint">{it.note}</p>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.tier} aria-label={g.heading} className="stack-tight">
          <h2>{g.heading}</h2>
          <ul className="plain-list fit-list">
            {g.reqs.map((r) => (
              <Line key={r.id} req={r} item={item(r.id)} records={records} />
            ))}
          </ul>
        </section>
      ))}

      {boilerplate.length > 0 && (
        <section aria-label={STANDARD_WORDING} className="stack-tight">
          <Button variant="ghost" aria-expanded={showStandard} onClick={() => setShowStandard((s) => !s)}>
            {STANDARD_WORDING}
          </Button>
          {showStandard && (
            <ul className="plain-list">
              {boilerplate.map((r) => (
                <li key={r.id}>{r.text}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
