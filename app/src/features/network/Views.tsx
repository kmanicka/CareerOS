import { useId, useState, type ReactNode } from 'react'
import { localDay } from '../../domain/days'
import { jobVerdict } from '../../domain/dealBreakers'
import type { Contact, Target } from '../../model/types'
import { contactHash } from '../../router'
import { Button, Card, Select, Tag } from '../../ui'
import { VERDICT_WORDS } from '../messages'
import type { NetworkState } from './networkStore'
import {
  ALL_CAPTION,
  ALONE_HINT,
  ALONE_TITLE,
  COL_ACTIONS,
  COL_BY,
  COL_COMPANY_ROLE,
  COL_CONTACT,
  COL_LAST,
  COL_NAME,
  COL_NEXT_STEP,
  COL_RELATIONSHIP,
  COL_TAGS,
  COL_WARMTH,
  DUE_CAPTION,
  LOG_IT,
  NEXT_STEPS_SET,
  NONE,
  NOTHING_DUE,
  NO_WARM,
  PEOPLE,
  RELATIONSHIP_WORDS,
  SAVED_JOBS,
  SEARCH,
  SEARCH_PLACEHOLDER,
  SORT_BY,
  SORT_WORDS,
  WARMTH_WORDS,
  WARM_CAPTION,
  allCount,
  byDay,
  companyRole,
  logItFor,
  matchCaption,
  matchCount,
  noJobsAt,
  roleAt,
  shortDay,
  stepBy,
  warmCount
} from './copy'
import { byCompany, dueThisWeek, search, sortContacts, warmContacts, type Sort } from './network'
import { spellingsOf } from '../../domain/contacts'
import { titleOf } from '../../domain/targets'

const jobHref = (t: Target) => `#/targets/${encodeURIComponent(t.id)}`

/** A warmth in words: always a word, never a colour scale. */
export const WarmthTag = ({ c }: { c: Contact }) => (c.warmth ? <Tag>{WARMTH_WORDS[c.warmth]}</Tag> : null)

/** The name, a link to the contact's page. */
const NameLink = ({ c }: { c: Contact }) => <a href={contactHash(c.id)}>{c.name}</a>

/** A saved job in By company and on a contact's page: its link, then its verdict and stage in words. */
export function JobLine({ t, s, today, title }: { t: Target; s: NetworkState; today: Date; title?: boolean }) {
  const v = jobVerdict(t, s.fits.get(t.id), s.records, s.answers, s.direction, today).verdict
  return (
    <li>
      <a href={jobHref(t)}>{title ? titleOf(t) : t.role}</a>
      <span className="net-sub">
        {v && <Tag tone={v === 'skip' ? 'neutral' : 'new'}>{VERDICT_WORDS[v]}</Tag>} {t.status}
      </span>
    </li>
  )
}

/**
 * The contacts as a table (a name is its row's header and a link), or on a phone as a list of links: name, a line
 * under it, and warmth. Never a table that scrolls sideways on a phone.
 */
function People({
  rows,
  caption,
  narrow,
  columns,
  cells,
  sub,
  action
}: {
  rows: Contact[]
  caption: string
  narrow: boolean
  columns: string[]
  cells: (c: Contact) => ReactNode[]
  /** The line under the name: in the table's first cell, and in the phone's list. */
  sub?: (c: Contact) => ReactNode
  /** A button for the row: the table's last column (its header for screen readers only), or after the phone's link. */
  action?: (c: Contact) => ReactNode
}) {
  if (narrow)
    return (
      <ul className="net-list" aria-label={caption}>
        {rows.map((c) => (
          <li key={c.id}>
            <a href={contactHash(c.id)}>
              <b>{c.name}</b>
              <span className="net-sub">
                {sub ? sub(c) : companyRole(c.company, c.role)} <WarmthTag c={c} />
              </span>
            </a>
            {action?.(c)}
          </li>
        ))}
      </ul>
    )
  return (
    <div className="jobs-table-wrap">
      <table className="jobs-table net">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
            {action && (
              <th scope="col">
                <span className="sr-only">{COL_ACTIONS}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <th scope="row">
                <NameLink c={c} />
                {sub && <div className="net-sub">{sub(c)}</div>}
              </th>
              {cells(c).map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
              {action && <td>{action(c)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Due this week: the next steps the person set, due by Sunday, each with Log it. The coach's This week list comes above
 * it (#526).
 */
export function DueView({
  s,
  today,
  narrow,
  onLog
}: {
  s: NetworkState
  today: Date
  narrow: boolean
  onLog: (c: Contact) => void
}) {
  const day = localDay(today)
  const due = dueThisWeek(s.contacts, today)
  return (
    <div className="stack-tight">
      <h2 className="net-section-title">{NEXT_STEPS_SET}</h2>
      {due.length === 0 ? (
        <p className="net-sub">{NOTHING_DUE}</p>
      ) : (
        <People
          rows={due}
          caption={DUE_CAPTION}
          narrow={narrow}
          columns={[COL_CONTACT, COL_NEXT_STEP, COL_BY]}
          sub={(c) => (narrow ? stepBy(c.nextStep!.text, c.nextStep!.due, day) : roleAt(c.role, c.company))}
          cells={(c) => [c.nextStep!.text, byDay(c.nextStep!.due!, day)]}
          action={(c) => (
            <Button size="sm" aria-label={logItFor(c.name)} onClick={() => onLog(c)}>
              {LOG_IT}
            </Button>
          )}
        />
      )}
    </div>
  )
}

/** Warm: close and know-well contacts, the longest since last contact first. */
export function WarmView({ s, today, narrow }: { s: NetworkState; today: Date; narrow: boolean }) {
  const day = localDay(today)
  const rows = warmContacts(s.contacts)
  if (rows.length === 0) return <p className="net-count">{NO_WARM}</p>
  return (
    <>
      <p className="net-count">{warmCount(rows.length)}</p>
      <People
        rows={rows}
        caption={WARM_CAPTION}
        narrow={narrow}
        columns={[COL_NAME, COL_RELATIONSHIP, COL_WARMTH, COL_LAST, COL_NEXT_STEP]}
        sub={(c) => roleAt(c.role, c.company)}
        cells={(c) => [
          c.relationship ? RELATIONSHIP_WORDS[c.relationship] : NONE,
          <WarmthTag key="w" c={c} />,
          c.lastContact ? shortDay(c.lastContact, day) : NONE,
          c.nextStep ? stepBy(c.nextStep.text, c.nextStep.due, day) : NONE
        ]}
      />
    </>
  )
}

/** One card per company: the people there, and the saved jobs there; then the jobs where they know no one yet. */
export function CompanyView({ s, today }: { s: NetworkState; today: Date }) {
  const { groups, alone } = byCompany(s.contacts, s.targets, spellingsOf(s.records))
  return (
    <>
      {groups.map((g) => (
        <Card key={g.company} title={g.company} titleAs="h2">
          <div className="net-company-grid">
            <div className="net-company-col">
              <h3>{PEOPLE}</h3>
              <ul className="net-plain">
                {g.people.map((c) => (
                  <li key={c.id}>
                    <NameLink c={c} />
                    <span className="net-sub">
                      {[c.role, c.relationship && RELATIONSHIP_WORDS[c.relationship]].filter(Boolean).join(' · ')}{' '}
                      <WarmthTag c={c} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="net-company-col">
              <h3>{SAVED_JOBS}</h3>
              {g.jobs.length ? (
                <ul className="net-plain">
                  {g.jobs.map((t) => (
                    <JobLine key={t.id} t={t} s={s} today={today} />
                  ))}
                </ul>
              ) : (
                <p className="net-sub">{noJobsAt(g.company)}</p>
              )}
            </div>
          </div>
        </Card>
      ))}
      {alone.length > 0 && (
        <div className="stack-tight">
          <h2 className="net-section-title">{ALONE_TITLE}</h2>
          <ul className="net-plain">
            {alone.map((t) => (
              <li key={t.id}>
                <a href={jobHref(t)}>{titleOf(t)}</a>
              </li>
            ))}
          </ul>
          <p className="net-sub">{ALONE_HINT}</p>
        </div>
      )}
    </>
  )
}

const SORTS: Sort[] = ['last', 'name', 'company', 'next']

/** All: search (on this device) and sort, with how many match. */
export function AllView({ s, today, narrow }: { s: NetworkState; today: Date; narrow: boolean }) {
  const day = localDay(today)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('last')
  const searchId = useId()
  const query = q.trim()
  const rows = sortContacts(search(s.contacts, query), sort)
  return (
    <>
      <div className="net-toolbar">
        <div className="field">
          <div className="label-row">
            <label htmlFor={searchId}>{SEARCH}</label>
          </div>
          <input
            id={searchId}
            className="input"
            type="search"
            value={q}
            placeholder={SEARCH_PLACEHOLDER}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          className="net-sort"
          label={SORT_BY}
          value={SORT_WORDS[sort]}
          placeholder={null}
          options={SORTS.map((x) => SORT_WORDS[x])}
          onChange={(v) => setSort(SORTS.find((x) => SORT_WORDS[x] === v) ?? 'last')}
        />
      </div>
      <p className="net-count" role="status">
        {query ? matchCount(rows.length, s.contacts.length, query) : allCount(rows.length)}
      </p>
      {rows.length > 0 && (
        <People
          rows={rows}
          caption={query ? matchCaption(query) : ALL_CAPTION}
          narrow={narrow}
          columns={[COL_NAME, COL_COMPANY_ROLE, COL_RELATIONSHIP, COL_WARMTH, COL_LAST, COL_TAGS]}
          cells={(c) => [
            companyRole(c.company, c.role),
            c.relationship ? RELATIONSHIP_WORDS[c.relationship] : NONE,
            c.warmth ? <WarmthTag key="w" c={c} /> : NONE,
            c.lastContact ? shortDay(c.lastContact, day) : NONE,
            c.tags?.length ? c.tags.join(', ') : NONE
          ]}
        />
      )}
    </>
  )
}
