import { useEffect, useState } from 'react'
import type { ReqTier, Target } from '../../model/types'
import { Banner, Button, Entry, Field, Select, Tag } from '../../ui'
import { STATUSES, TIER_HEADINGS, type TargetEdit } from './targetLogic'

const DAY = 86_400_000
const TIER_LABEL: Record<ReqTier, string> = {
  gate: 'Must have',
  core: 'Core',
  listed: 'Listed',
  boilerplate: 'Boilerplate'
}
const TIER_ORDER: ReqTier[] = ['gate', 'core', 'listed', 'boilerplate']
const HEADINGS = ([1, 2, 3, 4] as const).map((t) => TIER_HEADINGS[t])

export const titleOf = (t: Pick<Target, 'company' | 'role'>) => `${t.company} · ${t.role}`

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
      toggleLabel={`Edit ${title}`}
      tags={<Tag>{t.status}</Tag>}
      meta={[
        t.reason ? <span key="r">{t.reason}</span> : null,
        <span key="n">Next step: {t.nextStep}</span>,
        old ? (
          <span key="p" className="dim">
            Posted over 3 weeks ago
          </span>
        ) : null
      ]}
    >
      <fieldset className="row-fields" disabled={saving}>
        <div className="grid">
          <Select
            label="Tier"
            value={TIER_HEADINGS[t.tier]}
            options={HEADINGS}
            onChange={(v) => {
              const n = HEADINGS.indexOf(v) + 1
              if (n && n !== t.tier) onEdit({ tier: n as Target['tier'] })
            }}
          />
          <Select
            label="Status"
            value={t.status}
            options={STATUSES}
            onChange={(v) => {
              if (v && v !== t.status) onEdit({ status: v as Target['status'] })
            }}
          />
          <div className="span2" onBlur={() => commit('reason')}>
            <Field label="Reason" value={draft.reason} onChange={(v) => setDraft((d) => ({ ...d, reason: v }))} />
          </div>
          <div className="span2" onBlur={() => commit('nextStep')}>
            <Field
              label="Next step"
              value={draft.nextStep}
              onChange={(v) => setDraft((d) => ({ ...d, nextStep: v }))}
            />
          </div>
          <div className="span2" onBlur={() => commit('contact')}>
            <Field
              label="Contact"
              value={draft.contact}
              onChange={(v) => setDraft((d) => ({ ...d, contact: v }))}
              hint="Someone you know there, or the recruiter."
            />
          </div>
        </div>

        {(t.location || t.pay || t.postedOn) && (
          <div className="entry-meta">
            {t.location && <span>{t.location}</span>}
            {t.pay && <span>{t.pay}</span>}
            {t.postedOn && <span>Posted {t.postedOn}</span>}
          </div>
        )}

        {t.knockouts.length > 0 && (
          <div className="stack-tight">
            <div className="flabel">Questions the application may ask</div>
            <ul className="plain-list">
              {t.knockouts.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </div>
        )}
        {requirements.length > 0 && (
          <div className="stack-tight">
            <div className="flabel">What the posting asks for</div>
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
            Remove this job? Its fit read and resume go too.
            <div className="row-start">
              <Button variant="danger" disabled={saving} onClick={onRemove} aria-label={`Yes, remove ${title}`}>
                Yes, remove
              </Button>
              <Button disabled={saving} onClick={() => setAsking(false)} aria-label={`Keep ${title}`}>
                Keep it
              </Button>
            </div>
          </Banner>
        ) : (
          <div className="row-start">
            {t.url && /^https:\/\//i.test(t.url) && (
              <Button variant="ghost" onClick={() => onOpen(t.url!)} aria-label={`Open the posting for ${title}`}>
                Open the posting
              </Button>
            )}
            <span className="spacer" />
            <Button variant="danger" disabled={saving} onClick={() => setAsking(true)} aria-label={`Remove ${title}`}>
              Remove
            </Button>
          </div>
        )}
      </fieldset>
    </Entry>
  )
}
