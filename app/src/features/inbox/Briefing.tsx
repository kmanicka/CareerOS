import { Copy } from 'lucide-react'
import type { NextStep } from '../../model/types'
import {
  coachChatHash,
  coachEditHash,
  contactHash,
  contactNoteHash,
  jobChatHash,
  jobFollowUpHash,
  navigate
} from '../../router'
import { Avatar, Banner, Button, Card, NextSteps, Row, Rows, announce, useToast } from '../../ui'
import { useCanvas } from '../canvas'
import { drawStep } from '../chat'
import {
  BRIEF_SOURCE,
  CHECK_SCHEDULE,
  COPIED,
  COPY_RUN_NOW,
  DONE_BRIEFING,
  DRAFT_FOLLOW_UP,
  DUE,
  FOUND,
  IN_A_ROW_WHY,
  MISSED_WHY,
  NEXT_PICKED,
  NEXT_STEPS,
  NOT_NOW,
  OPEN_SOURCE,
  PREPARE,
  SINCE,
  copyByHand,
  deadlineFor,
  draftFor,
  dueOn,
  followUpWith,
  foundWords,
  interviewFor,
  jobTitle,
  missedInARow,
  missedTitle,
  onItsSchedule,
  onOpening,
  prepareFor,
  runNow,
  sinceWords,
  staysOn,
  yourBriefing
} from './copy'
import { MISSED_IN_A_ROW } from '../../domain/briefings'
import type { Briefing, Missed, View } from './inbox'

const weekday = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long' })
const dateWords = (day: string, time?: string) =>
  new Date(`${day}T${time ?? '12:00'}`).toLocaleString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    ...(time ? { hour: 'numeric', minute: '2-digit' } : {})
  })

/** Copies a prompt for a Claude chat, saying where to paste it, or what to type when the clipboard is blocked. */
export function useCopy() {
  const toast = useToast()
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      announce(COPIED)
      toast.show(COPIED)
    } catch {
      toast.show(copyByHand(text))
    }
  }
}

/**
 * A coach's briefing on Today (PRD v2.5 9.3, docs/design/2.5/inbox.html): who left it and when, Since last time (code's,
 * from the activity log), Due, Next steps (drawn by code, as in a coach turn) and Found. Done marks it accepted: it
 * leaves Today and stays on the coach's page.
 */
export function BriefingCard({
  b,
  view,
  coach,
  busy,
  onDone
}: {
  b: Briefing
  view: View
  coach: string | null
  busy: boolean
  onDone: () => void
}) {
  const canvas = useCanvas()
  const copy = useCopy()
  const contacts = new Map(view.contacts.map((c) => [c.id, c]))
  const targets = new Map(view.targets.map((t) => [t.id, t]))
  const at = new Date(b.at)
  const title = yourBriefing(weekday(at))
  const head = `brief-${b.id}`
  const since = view.since.get(b.id)
  const look = { targets, byId: new Map(view.records.map((r) => [r.id, r])) }
  const steps = b.next.flatMap((s, i) => {
    const d = drawStep(s, look)
    return d ? [{ i, s, d }] : []
  })
  const kinds = { job: 0, resource: 0, event: 0, other: 0 }
  for (const id of b.found) {
    const k = view.inbox.items.find((x) => x.id === id)?.kind
    kinds[k === 'job' || k === 'resource' || k === 'event' ? k : 'other']++
  }
  const pick = (s: NextStep) => {
    const job = s.target ?? ''
    switch (s.action) {
      case 'openJob':
        return navigate(`#/targets/${encodeURIComponent(job)}`)
      case 'readFit':
        return navigate(jobChatHash(job, true))
      case 'talkJob':
      case 'prepInterview':
        return navigate(jobChatHash(job))
      case 'draftFollowUp':
        return navigate(jobFollowUpHash(job))
      case 'confirmFact':
        return canvas ? canvas.open({ kind: 'fact', id: job }) : navigate('#/profile')
      case 'addResume':
      case 'reviewFacts':
        return navigate('#/profile')
      case 'takeBreak':
        return navigate('#/settings')
      case 'inChat':
      case 'askInChat':
        return void copy(s.prompt ?? '')
      default:
        return navigate(coachChatHash(b.coach))
    }
  }
  return (
    <section className="today-section" aria-label={title}>
      <Card title={<span id={head}>{title}</span>} titleAs="h2" className="ib-brief">
        <p className="ib-brief-who" data-coach={b.coach}>
          <Avatar initial={(coach ?? '?').charAt(0).toUpperCase()} size="sm" />
          {coach && <span className="ib-brief-name">{coach}</span>}
          <span>
            {(b.via === 'open' ? onOpening : onItsSchedule)(
              at.toLocaleString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              })
            )}
          </span>
        </p>
        <div className="ib-brief-part">
          <h3>{SINCE}</h3>
          {since && (
            <p>
              {sinceWords({
                ...since,
                moved: since.moved.map((m) => ({ company: targets.get(m.id)?.company, to: m.to }))
              })}
            </p>
          )}
        </div>
        {b.due.length > 0 && (
          <div className="ib-brief-part">
            <h3>{DUE}</h3>
            <Rows label={DUE}>
              {b.due.map((d, i) => {
                const c = d.contactId ? contacts.get(d.contactId) : undefined
                const t = d.targetId ? targets.get(d.targetId) : undefined
                const job = t ? jobTitle(t.role, t.company) : ''
                const [label, href, action, actionHref, actionName] =
                  d.kind === 'follow-up' && c
                    ? [
                        followUpWith(c.name, c.company),
                        contactHash(c.id),
                        DRAFT_FOLLOW_UP,
                        contactNoteHash(c.id),
                        draftFor(c.name)
                      ]
                    : t
                      ? [
                          d.kind === 'interview' ? interviewFor(job) : deadlineFor(job),
                          `#/targets/${encodeURIComponent(t.id)}`,
                          d.kind === 'interview' ? PREPARE : null,
                          jobChatHash(t.id),
                          prepareFor(job)
                        ]
                      : [null, '', null, '', '']
                if (!label) return null
                return (
                  <Row
                    key={i}
                    label={
                      <a className="today-item" href={href}>
                        {label}
                      </a>
                    }
                    trailing={
                      action && (
                        <a className="btn sm" href={actionHref} aria-label={actionName}>
                          {action}
                        </a>
                      )
                    }
                  >
                    {d.kind === 'follow-up' ? dueOn(dateWords(d.date, d.time)) : dateWords(d.date, d.time)}
                  </Row>
                )
              })}
            </Rows>
          </div>
        )}
        {steps.length > 0 && (
          <div className="ib-brief-part">
            <NextSteps
              title={NEXT_STEPS}
              pickedWords={NEXT_PICKED}
              steps={steps.map(({ i, s, d }) => ({ id: String(i), label: d.label, why: s.why?.text }))}
              onPick={(id) => {
                const s = b.next[Number(id)]
                if (s) pick(s)
              }}
            />
          </div>
        )}
        {b.found.length > 0 && (
          <div className="ib-brief-part">
            <h3>{FOUND}</h3>
            <p>{foundWords(kinds)}</p>
          </div>
        )}
        <p className="ib-meta">{b.via === 'open' ? OPEN_SOURCE : BRIEF_SOURCE}</p>
        <div className="ui-actions">
          <Button disabled={busy} onClick={onDone}>
            {DONE_BRIEFING}
          </Button>
          {coach && <span className="hint">{staysOn(coach)}</span>}
        </div>
      </Card>
    </section>
  )
}

/**
 * A scheduled run that left no briefing (PRD v2.5 9.4): a note, not an alert. CareerOS can't see the task's output,
 * so it says there is no reason rather than guess one. After three in a row it says so once, then nothing until a run
 * leaves a briefing.
 */
export function MissedNote({ m, onSeen }: { m: Missed; onSeen: () => void }) {
  const copy = useCopy()
  const many = m.streak >= MISSED_IN_A_ROW
  return (
    <Banner>
      <b>{many ? missedInARow(m.coach.name) : missedTitle(weekday(m.at), m.coach.name)}</b>{' '}
      {many ? IN_A_ROW_WHY : MISSED_WHY}
      <div className="ui-actions ib-missed-actions">
        {many ? (
          <a className="btn" href={coachEditHash(m.coach.id)}>
            {CHECK_SCHEDULE}
          </a>
        ) : (
          <Button onClick={() => void copy(runNow(m.coach.name))}>
            <Copy size={16} aria-hidden />
            {COPY_RUN_NOW}
          </Button>
        )}
        <Button variant="ghost" onClick={onSeen}>
          {NOT_NOW}
        </Button>
      </div>
    </Banner>
  )
}
