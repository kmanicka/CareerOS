import { useEffect, useState } from 'react'
import { titleOf } from '../../domain/targets'
import type { ReqTier, Target } from '../../model/types'
import { Banner, Button, Entry, Field, Select, Tag } from '../../ui'
import { STATUSES, type TargetEdit } from './targetLogic'
import {
  CONTACT,
  CONTACT_HINT,
  KEEP,
  KNOCKOUTS,
  NEXT_STEP,
  OPEN_POSTING,
  POSTED_LONG_AGO,
  REASON,
  REMOVE,
  REMOVE_ASK,
  REQUIREMENTS,
  STATUS,
  TIER,
  TIER_HEADINGS,
  TIER_LABEL,
  YES_REMOVE,
  editJob,
  keep,
  nextStep,
  openPosting,
  posted,
  removeJob,
  yesRemove
} from './copy'

const DAY = 86_400_000
const TIER_ORDER: ReqTier[] = ['gate', 'core', 'listed', 'boilerplate']
const HEADINGS = ([1, 2, 3, 4] as const).map((t) => TIER_HEADINGS[t])

/** True when the posting is more than 21 days old. */
export function postedLong(postedOn: string | undefined, today: Date): boolean {
  const t = postedOn ? Date.parse(`${postedOn}T00:00:00Z`) : NaN
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  return !Number.isNaN(t) && midnight - t > 21 * DAY
}

/** One job: what it is, where it stands, and the controls to change it. A change is one save. */
export function TargetRow({
  target: t,
  saving,
  today,
  onEdit,
  onRemove,
  onOpen
}: {
  target: Target
  saving: boolean
  today: Date
  onEdit: (edit: TargetEdit) => void
  onRemove: () => void
  onOpen: (url: string) => void
}) {
  const title = titleOf(t)
  const [asking, setAsking] = useState(false)
  const [draft, setDraft] = useState({ reason: t.reason, nextStep: t.nextStep, contact: t.contact ?? '' })
  // When a save ends, show what is stored: the new value, or the old one if it failed.
  useEffect(() => {
    if (!saving) setDraft({ reason: t.reason, nextStep: t.nextStep, contact: t.contact ?? '' })
  }, [saving, t.reason, t.nextStep, t.contact])

  const commit = (key: 'reason' | 'nextStep' | 'contact') => {
    const value = draft[key].trim()
    if (value !== (t[key] ?? '')) onEdit({ [key]: value })
  }
  const requirements = TIER_ORDER.flatMap((tier) => t.requirements.filter((r) => r.tier === tier))
  const old = postedLong(t.postedOn, today)

  return (
    <Entry
      title={title}
      href={`#/targets/${encodeURIComponent(t.id)}`}
      toggleLabel={editJob(title)}
      tags={<Tag>{t.status}</Tag>}
      meta={[
        t.reason ? <span key="r">{t.reason}</span> : null,
        <span key="n">{nextStep(t.nextStep)}</span>,
        old ? (
          <span key="p" className="dim">
            {POSTED_LONG_AGO}
          </span>
        ) : null
      ]}
    >
      <fieldset className="row-fields" disabled={saving}>
        <div className="grid">
          <Select
            label={TIER}
            value={TIER_HEADINGS[t.tier]}
            options={HEADINGS}
            onChange={(v) => {
              const n = HEADINGS.indexOf(v) + 1
              if (n && n !== t.tier) onEdit({ tier: n as Target['tier'] })
            }}
          />
          <Select
            label={STATUS}
            value={t.status}
            options={STATUSES}
            onChange={(v) => {
              if (v && v !== t.status) onEdit({ status: v as Target['status'] })
            }}
          />
          <div className="span2" onBlur={() => commit('reason')}>
            <Field label={REASON} value={draft.reason} onChange={(v) => setDraft((d) => ({ ...d, reason: v }))} />
          </div>
          <div className="span2" onBlur={() => commit('nextStep')}>
            <Field
              label={NEXT_STEP}
              value={draft.nextStep}
              onChange={(v) => setDraft((d) => ({ ...d, nextStep: v }))}
            />
          </div>
          <div className="span2" onBlur={() => commit('contact')}>
            <Field
              label={CONTACT}
              value={draft.contact}
              onChange={(v) => setDraft((d) => ({ ...d, contact: v }))}
              hint={CONTACT_HINT}
            />
          </div>
        </div>

        {(t.location || t.pay || t.postedOn) && (
          <div className="entry-meta">
            {t.location && <span>{t.location}</span>}
            {t.pay && <span>{t.pay}</span>}
            {t.postedOn && <span>{posted(t.postedOn)}</span>}
          </div>
        )}

        {t.knockouts.length > 0 && (
          <div className="stack-tight">
            <div className="flabel">{KNOCKOUTS}</div>
            <ul className="plain-list">
              {t.knockouts.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </div>
        )}
        {requirements.length > 0 && (
          <div className="stack-tight">
            <div className="flabel">{REQUIREMENTS}</div>
            <ul className="plain-list">
              {requirements.map((r) => (
                <li key={r.id}>
                  <span>{r.text}</span> <Tag>{TIER_LABEL[r.tier]}</Tag>
                </li>
              ))}
            </ul>
          </div>
        )}

        {asking ? (
          <Banner>
            {REMOVE_ASK}
            <div className="row-start">
              <Button variant="danger" disabled={saving} onClick={onRemove} aria-label={yesRemove(title)}>
                {YES_REMOVE}
              </Button>
              <Button disabled={saving} onClick={() => setAsking(false)} aria-label={keep(title)}>
                {KEEP}
              </Button>
            </div>
          </Banner>
        ) : (
          <div className="row-start">
            {t.url && /^https:\/\//i.test(t.url) && (
              <Button variant="ghost" onClick={() => onOpen(t.url!)} aria-label={openPosting(title)}>
                {OPEN_POSTING}
              </Button>
            )}
            <span className="spacer" />
            <Button variant="danger" disabled={saving} onClick={() => setAsking(true)} aria-label={removeJob(title)}>
              {REMOVE}
            </Button>
          </div>
        )}
      </fieldset>
    </Entry>
  )
}
