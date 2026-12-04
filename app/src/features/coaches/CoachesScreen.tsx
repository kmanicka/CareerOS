import { useEffect, useState } from 'react'
import { Clock, FileText, Plus } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Coach } from '../../model/types'
import { MAX_OWN_COACHES } from '../../runtime/limits'
import { NEW_COACH_HASH, coachHash } from '../../router'
import { Avatar, Banner, Button, Empty, PageHeader, StatusLine, Switch, useToast } from '../../ui'
import { TRY_AGAIN } from '../messages'
import { SaveError } from '../SaveError'
import {
  ALWAYS_ON,
  BRIEFINGS_PAUSED,
  BUILT_IN_HEADING,
  CAREER_STAYS_ON,
  COACHES,
  COACHES_FAILED,
  COACHES_LEDE,
  NEW_COACH,
  NOT_SCHEDULED,
  onOpen,
  NO_BRIEFINGS_YET,
  NO_OWN,
  NO_OWN_BODY,
  OFF_NOTE,
  OWN_FULL,
  READING_COACHES,
  UNDO,
  YOUR_COACHES,
  lastBriefing,
  ownCount,
  turnedOff
} from './copy'
import { alwaysOn, askedWords, briefingsFor, dateWords, ownCoaches, scheduleWords } from './list'
import { createCoachesPageStore, type CoachesPageState } from './pageStore'
import './coaches.css'

/** A coach's initial for its avatar. */
export const initialOf = (c: Coach) => c.name.charAt(0).toUpperCase()

/**
 * Turns a coach on or off. Off says so in a toast with Undo, which stays until the person's next action (Toast.tsx);
 * Undo puts focus back on the switch.
 */
export function useToggle(s: CoachesPageState) {
  const toast = useToast()
  return async (c: Coach, on: boolean) => {
    if ((await s.setEnabled(c.id, on)) && !on)
      toast.show(turnedOff(c.name), { label: UNDO, run: () => void s.setEnabled(c.id, true) })
  }
}

/** The status line while the coaches are read, then the error banner if they couldn't be. */
export function Reading({ s }: { s: CoachesPageState }) {
  if (s.loadError)
    return (
      <Banner tone="error">
        {COACHES_FAILED}
        <div className="ui-actions coaches-retry">
          <Button onClick={() => void s.load()}>{TRY_AGAIN}</Button>
        </div>
      </Banner>
    )
  return <StatusLine>{READING_COACHES}</StatusLine>
}

function CoachRow({ coach, s, onToggle }: { coach: Coach; s: CoachesPageState; onToggle: (on: boolean) => void }) {
  const fixed = alwaysOn(coach.id)
  const asked = askedWords(coach.schedule)
  const schedule = scheduleWords(coach) ?? (asked && onOpen(asked))
  const { runs, paused } = briefingsFor(coach, s.briefings, s.prefs)
  const note = fixed ? CAREER_STAYS_ON : coach.enabled ? (paused ? BRIEFINGS_PAUSED : null) : OFF_NOTE
  return (
    <li className="coach-row" data-coach={coach.id}>
      <Avatar initial={initialOf(coach)} size="lg" />
      <div>
        <a className="coach-row-name" href={coachHash(coach.id)}>
          {coach.name}
        </a>
        <p className="coach-row-purpose">{coach.purpose}</p>
        <p className="coach-row-meta">
          <span className={schedule ? undefined : 'quiet'}>
            <Clock size={14} aria-hidden />
            {schedule ?? NOT_SCHEDULED}
          </span>
          <span className={runs.last ? undefined : 'quiet'}>
            <FileText size={14} aria-hidden />
            {runs.last ? lastBriefing(dateWords(runs.last)) : NO_BRIEFINGS_YET}
          </span>
          {note && <span>{note}</span>}
        </p>
      </div>
      {fixed ? (
        <span className="coach-always">{ALWAYS_ON}</span>
      ) : (
        <Switch title={coach.name} titleHidden checked={coach.enabled} onChange={onToggle} />
      )}
    </li>
  )
}

/** The Coaches page (PRD v2.5 6.1): the built-in coaches, then the person's own, each with an on/off switch. */
export function CoachesScreen({ repo }: { repo: Repo }) {
  const [store] = useState(() => createCoachesPageStore(repo))
  const s = useStore(store)
  const toggle = useToggle(s)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const own = ownCoaches(s.coaches)
  const builtIn = s.coaches.filter((c) => !own.includes(c))
  const rows = (list: Coach[]) => (
    <ul className="coach-list">
      {list.map((c) => (
        <CoachRow key={c.id} coach={c} s={s} onToggle={(on) => void toggle(c, on)} />
      ))}
    </ul>
  )
  const newCoach = (lg = false) => (
    <a className={lg ? 'btn primary lg' : 'btn primary'} href={NEW_COACH_HASH}>
      <Plus size={16} aria-hidden />
      {NEW_COACH}
    </a>
  )
  return (
    <main className="page coaches">
      <PageHeader title={COACHES} lede={COACHES_LEDE} />
      {!s.loaded ? (
        <Reading s={s} />
      ) : (
        <>
          <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
          <section className="coaches-section" aria-labelledby="coaches-built-in">
            <div className="coaches-section-head">
              <h2 id="coaches-built-in" className="type-display">
                {BUILT_IN_HEADING}
              </h2>
            </div>
            {rows(builtIn)}
          </section>
          <section className="coaches-section" aria-labelledby="coaches-own">
            <div className="coaches-section-head">
              <h2 id="coaches-own" className="type-display">
                {YOUR_COACHES}
              </h2>
              {own.length > 0 && <p>{ownCount(own.length, MAX_OWN_COACHES)}</p>}
              {own.length > 0 &&
                (own.length < MAX_OWN_COACHES ? (
                  newCoach()
                ) : (
                  <span className="coach-new-limit">{OWN_FULL(MAX_OWN_COACHES)}</span>
                ))}
            </div>
            {own.length > 0 ? (
              rows(own)
            ) : (
              <Empty title={NO_OWN} action={newCoach(true)}>
                {NO_OWN_BODY}
              </Empty>
            )}
          </section>
        </>
      )}
    </main>
  )
}
