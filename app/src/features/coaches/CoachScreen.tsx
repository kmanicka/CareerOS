import { useEffect, useState } from 'react'
import { ChevronLeft, MessageCircle, Pencil } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import { COACHES_HASH, chatHash, coachChatHash, coachEditHash } from '../../router'
import { Avatar, EntryList, Entry, PageHeader, Switch, Tag } from '../../ui'
import { MISSED_IN_A_ROW } from '../../domain/briefings'
import { SaveError } from '../SaveError'
import {
  ALL_COACHES,
  ALWAYS_ON,
  BRIEFINGS,
  BRIEFINGS_PAUSED,
  COACH_GONE,
  COACH_GONE_BODY,
  CONVERSATIONS,
  DIDNT_RUN,
  EDIT,
  IN_A_ROW,
  NEW,
  NOTHING,
  NOT_SCHEDULED,
  NO_BRIEFINGS,
  NO_CONVERSATIONS,
  READS,
  SCHEDULE,
  SCHEDULED,
  SET_SCHEDULE,
  START_CONVERSATION,
  STATUS,
  TOOLS,
  TURN_ON_TO_TALK,
  briefingSummary,
  lastMessage,
  RUNS_ON_OPEN
} from './copy'
import { Reading, initialOf, useToggle } from './CoachesScreen'
import {
  alwaysOn,
  askedWords,
  briefingsFor,
  conversationsWith,
  dateWords,
  readWords,
  scheduleWords,
  toolWords
} from './list'
import { createCoachesPageStore } from './pageStore'
import './coaches.css'

const Back = () => (
  <a className="coach-back" href={COACHES_HASH}>
    <ChevronLeft size={16} aria-hidden />
    {ALL_COACHES}
  </a>
)

/**
 * A coach's page (PRD v2.5 6.1): Start a conversation and Edit, the coach at a glance, its briefings and its
 * conversations.
 */
export function CoachScreen({ repo, id }: { repo: Repo; id: string }) {
  const [store] = useState(() => createCoachesPageStore(repo))
  const s = useStore(store)
  const toggle = useToggle(s)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const coach = s.coaches.find((c) => c.id === id)
  if (!s.loaded)
    return (
      <main className="page coach-page">
        <Back />
        <Reading s={s} />
      </main>
    )
  if (!coach)
    return (
      <main className="page coach-page">
        <Back />
        <PageHeader title={COACH_GONE} lede={COACH_GONE_BODY} />
      </main>
    )
  const schedule = scheduleWords(coach)
  const asked = askedWords(coach.schedule)
  const conversations = conversationsWith(coach.id, s.conversations)
  const { runs, paused } = briefingsFor(coach, s.briefings, s.prefs)
  // Its briefings and the runs that left none, newest first (docs/design/2.5/inbox.html).
  const rows = [
    ...s.briefings.filter((b) => b.coach === coach.id).map((b) => ({ at: b.at, b })),
    ...runs.missed.map((d) => ({ at: d.toISOString(), b: null }))
  ].sort((x, y) => y.at.localeCompare(x.at))
  return (
    <main className="page coach-page" data-coach={coach.id}>
      <Back />
      <div className="coach-head">
        <Avatar initial={initialOf(coach)} size="lg" />
        <PageHeader title={coach.name} lede={coach.purpose} />
      </div>
      <div className="ui-actions">
        {coach.enabled && (
          <a className="btn primary lg" href={coachChatHash(coach.id)}>
            <MessageCircle size={16} aria-hidden />
            {START_CONVERSATION}
          </a>
        )}
        <a className="btn lg" href={coachEditHash(coach.id)}>
          <Pencil size={16} aria-hidden />
          {EDIT}
        </a>
      </div>
      {!coach.enabled && <p className="hint coach-hint">{TURN_ON_TO_TALK}</p>}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <dl className="coach-facts">
        <dt>{STATUS}</dt>
        <dd>
          {alwaysOn(coach.id) ? (
            ALWAYS_ON
          ) : (
            <Switch title={coach.name} titleHidden checked={coach.enabled} onChange={(on) => void toggle(coach, on)} />
          )}
        </dd>
        <dt>{SCHEDULE}</dt>
        <dd>
          {schedule ? (
            <span>
              <Tag tone="new">{SCHEDULED}</Tag> {schedule}
            </span>
          ) : asked ? (
            <span>
              <Tag>{RUNS_ON_OPEN}</Tag> {asked}
            </span>
          ) : (
            NOT_SCHEDULED
          )}
          {paused && <span className="coach-paused">{BRIEFINGS_PAUSED}</span>}
        </dd>
        <dt>{TOOLS}</dt>
        <dd>{toolWords(coach) || NOTHING}</dd>
        <dt>{READS}</dt>
        <dd>{readWords(coach) || NOTHING}</dd>
      </dl>
      <section className="coaches-section" aria-labelledby="coach-briefings">
        <div className="coaches-section-head">
          <h2 id="coach-briefings" className="type-display">
            {BRIEFINGS}
          </h2>
        </div>
        {runs.streak >= MISSED_IN_A_ROW && <p className="hint coach-hint">{IN_A_ROW}</p>}
        {rows.length > 0 ? (
          <EntryList>
            {rows.map(({ at, b }) => (
              <Entry
                key={`${b?.id ?? 'missed'}-${at}`}
                title={dateWords(at)}
                tags={b && !b.accepted ? <Tag tone="new">{NEW}</Tag> : undefined}
                meta={<span>{b ? briefingSummary(b.next, b.due, b.found) : DIDNT_RUN}</span>}
              />
            ))}
          </EntryList>
        ) : (
          <p className="hint coach-hint">
            {NO_BRIEFINGS} {!schedule && <a href={coachEditHash(coach.id)}>{SET_SCHEDULE}</a>}
          </p>
        )}
      </section>
      <section className="coaches-section" aria-labelledby="coach-conversations">
        <div className="coaches-section-head">
          <h2 id="coach-conversations" className="type-display">
            {CONVERSATIONS}
          </h2>
        </div>
        {conversations.length > 0 ? (
          <EntryList>
            {conversations.map((c) => (
              <Entry
                key={c.id}
                title={c.title}
                href={chatHash(c.id)}
                meta={<span>{lastMessage(dateWords(c.updatedAt))}</span>}
              />
            ))}
          </EntryList>
        ) : (
          <p className="hint coach-hint">{NO_CONVERSATIONS}</p>
        )}
      </section>
    </main>
  )
}
