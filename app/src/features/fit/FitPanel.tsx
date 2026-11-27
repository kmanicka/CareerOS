import { useState } from 'react'
import type { FitRead, Rec, Requirement, Target } from '../../model/types'
import { Button, Tag } from '../../ui'
import { KIND_LABEL, labelOf } from '../profile/recordFields'
import { RESULT_LABELS, VERDICT_WORDS, groupRequirements } from './fit'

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
        aria-label={`What supports ${req.text}`}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Hide what supports this' : 'What supports this'}
      </Button>
      {open && (
        <ul className="plain-list" aria-label={`Records behind ${req.text}`}>
          {mine.map((r) => (
            <li key={r.id}>
              {KIND_LABEL[r.kind]}: {labelOf(r)}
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
      <section className="verdict" aria-label="Verdict">
        <h2 className="verdict-word">{VERDICT_WORDS[fit.verdict]}</h2>
        <p className="verdict-reason">{fit.reason}</p>
        {target.tierSetBy === 'person' && <p className="hint">Claude's read: {fit.reason}</p>}
        <div className="row-start">
          <span className="hint">Read on {dateOf(fit.createdAt)}</span>
          <Button disabled={busy} onClick={onAgain}>
            Read again
          </Button>
        </div>
        {busy && (
          <span className="hint" role="status">
            Claude is reading. This can take a minute.
          </span>
        )}
        {changed && <p className="hint">Your profile has changed since this read.</p>}
      </section>

      {gaps.length > 0 && (
        <section aria-label="Work on these" className="stack-tight">
          <h2>Work on these</h2>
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
        <section aria-label="Standard wording" className="stack-tight">
          <Button variant="ghost" aria-expanded={showStandard} onClick={() => setShowStandard((s) => !s)}>
            Standard wording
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
