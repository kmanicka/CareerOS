import { Fragment, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { localDay } from '../../domain/days'
import type { NetworkEvent } from '../../model/types'
import { contactHash } from '../../router'
import { MAX_EVENTS } from '../../runtime/limits'
import { Button } from '../../ui'
import {
  ADD_AN_EVENT,
  COL_COMMUNITY,
  COL_EVENT,
  COL_KIND,
  COL_WHEN,
  COL_YOU,
  COMING_CAPTION,
  COMING_UP,
  COMMUNITIES,
  EVENTS_FULL,
  EVENTS_LEDE,
  EVENT_KIND_WORDS,
  FOLLOW_UP_WITH,
  GOING_WORDS,
  NONE,
  NO_EVENTS,
  PAST,
  PAST_CAPTION,
  editEvent,
  eventWhen
} from './copy'
import { eventSections } from './events'
import type { NetworkState } from './networkStore'

/**
 * One list of events: a table whose row header is the name (a button that opens it), or on a phone a list of names with
 * a line under each, never a table sideways.
 */
function List({
  title,
  caption,
  rows,
  narrow,
  name,
  columns,
  cells,
  sub,
  line
}: {
  title: string
  caption: string
  rows: NetworkEvent[]
  narrow: boolean
  name: (e: NetworkEvent) => ReactNode
  columns: string[]
  /** The cells after the name. */
  cells: (e: NetworkEvent) => ReactNode[]
  /** The table's line under the name. */
  sub: (e: NetworkEvent) => string
  /** The phone's line under the name. */
  line: (e: NetworkEvent) => ReactNode[]
}) {
  if (!rows.length) return null
  return (
    <div className="stack-tight">
      <h2 className="net-section-title">{title}</h2>
      {narrow ? (
        <ul className="ev-list" aria-label={caption}>
          {rows.map((e) => (
            <li key={e.id}>
              {name(e)}
              <span className="net-sub">
                {line(e)
                  .filter(Boolean)
                  .map((x, i) => (
                    <Fragment key={i}>
                      {i > 0 && ' · '}
                      {x}
                    </Fragment>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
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
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    {name(e)}
                    {sub(e) && <div className="net-sub">{sub(e)}</div>}
                  </th>
                  {cells(e).map((c, i) => (
                    <td key={i}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/**
 * The Events view, the fifth in the switch (PRD v2.5 7.3, docs/design/2.5/network-import.html states 1 and 8): coming
 * up (by day), communities (no day), then past, each with whether the person is going or went and who to follow up
 * with, each a link to their page. An event's name opens it to edit.
 */
export function EventsView({
  s,
  today,
  narrow,
  onOpen
}: {
  s: NetworkState
  today: Date
  narrow: boolean
  /** Opens the event drawer: an event to edit, or none to add one. */
  onOpen: (e?: NetworkEvent) => void
}) {
  const day = localDay(today)
  const { coming, communities, past } = eventSections(s.events, day)
  const full = s.events.length >= MAX_EVENTS
  const name = (e: NetworkEvent) => (
    <button
      type="button"
      className="net-link ev-name"
      data-event={e.id}
      aria-label={editEvent(e.name)}
      onClick={() => onOpen(e)}
    >
      {e.name}
    </button>
  )
  const people = (e: NetworkEvent) => {
    const who = e.followUp.flatMap((id) => s.contacts.filter((c) => c.id === id))
    if (!who.length) return null
    return (
      <span className="ev-people">
        {who.map((c, i) => (
          <Fragment key={c.id}>
            {i > 0 && ', '}
            <a href={contactHash(c.id)}>{c.name}</a>
          </Fragment>
        ))}
      </span>
    )
  }
  const going = (e: NetworkEvent) => (e.going ? GOING_WORDS[e.going] : NONE)
  const sub = (e: NetworkEvent) => [EVENT_KIND_WORDS[e.kind], e.host].filter(Boolean).join(' · ')
  const followUp = (e: NetworkEvent) =>
    people(e) && (
      <>
        {FOLLOW_UP_WITH} {people(e)}
      </>
    )
  const dated = {
    narrow,
    name,
    columns: [COL_EVENT, COL_WHEN, COL_YOU, FOLLOW_UP_WITH],
    cells: (e: NetworkEvent) => [eventWhen(e, day), going(e), people(e) ?? NONE],
    sub,
    line: (e: NetworkEvent) => [eventWhen(e, day), e.going && GOING_WORDS[e.going], followUp(e)]
  }
  return (
    <>
      <div className="ev-head">
        <p className="net-sub">{EVENTS_LEDE}</p>
        <span className="ev-add">
          <Button disabled={full} aria-describedby={full ? 'ev-full' : undefined} onClick={() => onOpen()}>
            <Plus size={16} aria-hidden />
            {ADD_AN_EVENT}
          </Button>
          {full && (
            <span className="hint" id="ev-full">
              {EVENTS_FULL}
            </span>
          )}
        </span>
      </div>
      {s.events.length === 0 && <p className="net-count">{NO_EVENTS}</p>}
      <List title={COMING_UP} caption={COMING_CAPTION} rows={coming} {...dated} />
      <List
        title={COMMUNITIES}
        caption={COMMUNITIES}
        rows={communities}
        narrow={narrow}
        name={name}
        columns={[COL_COMMUNITY, COL_KIND, FOLLOW_UP_WITH]}
        cells={(e) => [EVENT_KIND_WORDS[e.kind], people(e) ?? NONE]}
        sub={(e) => e.host ?? ''}
        line={(e) => [EVENT_KIND_WORDS[e.kind], followUp(e)]}
      />
      <List title={PAST} caption={PAST_CAPTION} rows={past} {...dated} />
    </>
  )
}
