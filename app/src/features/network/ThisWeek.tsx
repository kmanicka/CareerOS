import { useEffect, useState } from 'react'
import { spellingsOf } from '../../domain/contacts'
import { weekSteps, type WeekKind, type WeekStep } from '../../domain/week'
import type { Logged } from '../../model/network'
import type { Contact, InteractionKind } from '../../model/types'
import { contactNoteHash, jobReferralHash } from '../../router'
import type { Runtime } from '../../runtime/types'
import { Avatar, Banner, Button, Card, StatusLine, Tag, focusSoon } from '../../ui'
import {
  BY_CLAUDE,
  BY_CODE,
  CLAUDE_SAW,
  DONE,
  DRAFT,
  NETWORKING_COACH,
  NOTHING_THIS_WEEK,
  OPEN_EVENT,
  RANKING,
  THIS_WEEK,
  UNDO,
  WEEK_KIND_WORDS,
  WEEK_LEDE,
  WEEK_LIST,
  WHAT_CLAUDE_SAW,
  askReferral,
  doneLabel,
  draftNoteTo,
  draftReferralTo,
  followUpAfter,
  followUpMessage,
  followUpStep,
  goTo,
  goingTo,
  logged,
  noClaude,
  reconnectWith,
  thankFor,
  undoOf
} from './copy'
import type { NetworkState } from './networkStore'

/** The most steps shown at once: a few, never a quota. */
const SHOWN = 5
/** What Done logs for a contact's step; the drawer opens with it picked, and the person can change it. */
const DONE_KIND: Record<Exclude<WeekKind, 'event'>, InteractionKind> = {
  referral: 'messaged',
  reconnect: 'messaged',
  'follow-up': 'messaged',
  thank: 'thanks'
}

/** A step done here: what it says now, and its Undo. */
interface Done {
  text: string
  undo: () => Promise<boolean>
}

/** A step's words, drawn live from the records it names. */
interface Drawn {
  name: string
  text: string
  link?: string
}
type Row = { k: string; done: Done } | { k: string; step: WeekStep; d: Drawn }

/** A follow-up after an event the person listed the contact on (#527); none when the event is gone. */
function afterEvent(c: Contact, step: WeekStep, s: NetworkState, today: string) {
  const e = s.events.find((x) => x.id === step.eventId)
  return e && followUpAfter(c.name, c.company, e.name, step.day!, today)
}

/** A step drawn live from the records it names, or null when one of them is gone. */
function drawn(step: WeekStep, s: NetworkState, today: string): Drawn | null {
  const c = s.contacts.find((x) => x.id === step.contactId)
  const t = s.targets.find((x) => x.id === step.targetId)
  if (step.kind === 'event') {
    const e = s.events.find((x) => x.id === step.eventId)
    if (!e?.date || !t) return null
    return { name: e.name, text: goTo(e.name, e.date, t.company, today), ...(e.link ? { link: e.link } : {}) }
  }
  if (!c) return null
  const text =
    step.kind === 'referral'
      ? t && askReferral(c.name, c.company, t.role)
      : step.kind === 'reconnect'
        ? reconnectWith(c.name, c.company, c.lastContact, today)
        : step.kind === 'thank'
          ? thankFor(c.name, step.basis === 'referral' ? 'referral' : 'intro', step.day!, today)
          : step.basis === 'step'
            ? followUpStep(c.name, c.company, c.nextStep?.text ?? '', step.day!, today)
            : step.basis === 'event'
              ? afterEvent(c, step, s, today)
              : followUpMessage(c.name, c.company, step.day!, today)
  return text ? { name: c.name, text } : null
}

/**
 * The Networking coach's This week list (PRD v2.5 7.5, docs/design/2.5/network.html states 1 and 9). Code picks the
 * steps (domain/week.ts) and shows them at once, in date order; Claude orders them and says why, by contact number
 * only, and code names them here. Draft opens an existing template (a referral ask, or a note about the search); Done
 * logs it with the drawer, what happened already picked, and the step becomes a logged line with Undo.
 */
export function ThisWeek({
  s,
  rt,
  today,
  onLog
}: {
  s: NetworkState
  rt?: Runtime
  /** 'YYYY-MM-DD'. */
  today: string
  onLog: (c: Contact, kind: InteractionKind, after: (logged: Logged) => void) => void
}) {
  const steps = weekSteps({
    contacts: s.contacts,
    interactions: s.interactions,
    targets: s.targets,
    events: s.events,
    spellings: spellingsOf(s.records),
    today
  })
  const [done, setDone] = useState<Map<string, Done>>(new Map())
  const keys = steps.map((x) => x.key)
  useEffect(() => {
    if (rt) void s.rankWeek(rt, steps, today)
  }, [keys.join(' ')]) // eslint-disable-line react-hooks/exhaustive-deps
  const week = s.week
  const order = [...(week?.keys ?? []), ...keys, ...done.keys()].filter((k, i, all) => all.indexOf(k) === i)
  const rows = order
    .flatMap((k): Row[] => {
      if (done.has(k)) return [{ k, done: done.get(k)! }]
      const step = steps.find((x) => x.key === k)
      const d = step && drawn(step, s, today)
      return step && d ? [{ k, step, d }] : []
    })
    .slice(0, SHOWN)
  const byClaude = week?.by === 'claude'
  const finish = (k: string, d: Done) => {
    setDone((m) => new Map(m).set(k, d))
    focusSoon(() => document.querySelector<HTMLElement>(`[data-week-undo="${k}"]`))
  }
  const undo = async (k: string, d: Done) => {
    if (!(await d.undo())) return
    setDone((m) => {
      const n = new Map(m)
      n.delete(k)
      return n
    })
    focusSoon(() => document.querySelector<HTMLElement>(`[data-week-done="${k}"]`))
  }
  const doneOn = (step: WeekStep, name: string) => {
    if (step.kind === 'event') {
      const was = s.events.find((x) => x.id === step.eventId)?.going
      return () =>
        void s
          .setGoing(step.eventId!, 'going')
          .then((ok) => ok && finish(step.key, { text: goingTo(name), undo: () => s.setGoing(step.eventId!, was) }))
    }
    const c = s.contacts.find((x) => x.id === step.contactId)!
    return () =>
      onLog(c, DONE_KIND[step.kind as Exclude<WeekKind, 'event'>], (l) =>
        finish(step.key, { text: logged(c.name, l.line.kind, l.line.date, today), undo: () => s.unlog(l) })
      )
  }
  return (
    <Card
      kind={
        <span className="net-coach-head">
          <Avatar initial="N" size="sm" />
          <span className="ui-msg-who">{NETWORKING_COACH}</span>
        </span>
      }
      title={THIS_WEEK}
      titleAs="h2"
      className="net-week-card"
    >
      {rows.length === 0 ? (
        <p>{NOTHING_THIS_WEEK}</p>
      ) : (
        <>
          <p className="net-sub">{WEEK_LEDE}</p>
          {s.ranking && <StatusLine>{RANKING}</StatusLine>}
          {week?.by === 'code' && rt && <Banner tone="info">{noClaude(week.reason)}</Banner>}
          <ul className="net-week" aria-label={WEEK_LIST}>
            {rows.map((r) =>
              'done' in r ? (
                <li key={r.k}>
                  <p className="net-week-done">
                    <span>{r.done.text}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-week-undo={r.k}
                      aria-label={undoOf(r.done.text)}
                      onClick={() => void undo(r.k, r.done)}
                    >
                      {UNDO}
                    </Button>
                  </p>
                </li>
              ) : (
                <li key={r.k}>
                  <div className="net-week-kind">
                    <Tag tone={byClaude ? 'coach' : 'neutral'}>{WEEK_KIND_WORDS[r.step.kind]}</Tag>
                  </div>
                  <p className="net-week-text">{r.d.text}</p>
                  {byClaude && week.why[r.k] && <p className="net-week-why">{week.why[r.k]}</p>}
                  <div className="ui-actions">
                    {r.step.kind === 'referral' ? (
                      <a
                        className="btn sm primary"
                        href={jobReferralHash(r.step.targetId!)}
                        aria-label={draftReferralTo(r.d.name)}
                      >
                        {DRAFT}
                      </a>
                    ) : r.step.kind === 'event' ? (
                      r.d.link &&
                      rt && (
                        <Button size="sm" onClick={() => rt.openExternal(r.d.link!)}>
                          {OPEN_EVENT}
                        </Button>
                      )
                    ) : (
                      r.step.kind !== 'thank' && (
                        <a
                          className="btn sm primary"
                          href={contactNoteHash(r.step.contactId!)}
                          aria-label={draftNoteTo(r.d.name)}
                        >
                          {DRAFT}
                        </a>
                      )
                    )}
                    <Button
                      size="sm"
                      data-week-done={r.k}
                      aria-label={doneLabel(r.step.kind, r.d.name)}
                      disabled={s.busy}
                      onClick={doneOn(r.step, r.d.name)}
                    >
                      {DONE}
                    </Button>
                  </div>
                </li>
              )
            )}
          </ul>
          {byClaude && (
            <details className="net-seen">
              <summary>{WHAT_CLAUDE_SAW}</summary>
              <p>{CLAUDE_SAW}</p>
            </details>
          )}
          <p className="ui-msg-source">{byClaude ? BY_CLAUDE : BY_CODE}</p>
        </>
      )}
    </Card>
  )
}
