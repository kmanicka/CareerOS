import { useEffect } from 'react'
import { ChevronLeft, Plus } from 'lucide-react'
import { useStore } from 'zustand'
import { localDay } from '../../domain/days'
import { pathDone, pathFigures, weekNow } from '../../domain/paths'
import type { Repo } from '../../model/repo'
import type { LearningPath, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { LEARN_HASH, coachChatHash, pathHash } from '../../router'
import { Button, Card, Empty, PageHeader } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { SaveError } from '../SaveError'
import { searchSteps } from '../chat'
import {
  ADD_TO_LOG,
  ASK_SKILL,
  DONE,
  EMPTY_BODY,
  EMPTY_TITLE,
  HOURS_DONE,
  LEARN,
  LEDE,
  NO_PATHS_BODY,
  NO_PATHS_TITLE,
  OPEN_JOBS,
  PATHS,
  PATHS_DONE,
  READING,
  SEARCH_THIS_WEEK,
  forJobs,
  hoursAWeek,
  progressWords,
  targetOn
} from './copy'
import { LearnLog, useAddToLog } from './LearnLog'
import { LearnNext } from './LearnNext'
import { learnStoreFor, type LearnState } from './learnStore'
import './learn.css'

export const Back = () => (
  <a className="learn-back" href={LEARN_HASH}>
    <ChevronLeft size={16} aria-hidden />
    {LEARN}
  </a>
)

/** A path's progress: a bar, and always the same fact in words beside it (the words carry it). */
export function Progress({ path, today, done }: { path: LearningPath; today: string; done?: boolean }) {
  const f = pathFigures(path, today)
  return (
    <div className="learn-progress">
      <div
        className="learn-bar"
        role="progressbar"
        aria-label={HOURS_DONE}
        aria-valuemin={0}
        aria-valuemax={f.hours}
        aria-valuenow={f.hoursDone}
        aria-valuetext={progressWords(f.hoursDone, f.hours, f.stepsDone, f.steps, done)}
      >
        <span style={{ width: `${f.hours ? (100 * f.hoursDone) / f.hours : 0}%` }} />
      </div>
      <span className="learn-progress-words">{progressWords(f.hoursDone, f.hours, f.stepsDone, f.steps, done)}</span>
    </div>
  )
}

/** The companies of a path's saved jobs, as they are now. */
const companiesOf = (path: LearningPath, targets: Target[]) =>
  path.targetIds.flatMap((id) => targets.find((t) => t.id === id)?.company ?? [])

/** This week's search step for a path: learning never replaces the search (#341). */
function searchNow(path: LearningPath, targets: Target[], today: string): string | undefined {
  const now = weekNow(path, today)
  return searchSteps(targets, now)[now - 1]
}

function PathLine({ path, s, today }: { path: LearningPath; s: LearnState; today: string }) {
  const companies = companiesOf(path, s.targets)
  const f = pathFigures(path, today)
  const search = f.target ? searchNow(path, s.targets, today) : undefined
  return (
    <li className="learn-path">
      <h3 className="learn-path-title type-display">
        <a href={pathHash(path.id)}>{path.goal}</a>
      </h3>
      <p className="learn-meta">
        {companies.length > 0 && <span>{forJobs(companies)}</span>}
        <span>{hoursAWeek(path.hoursPerWeek)}</span>
        <span>{f.target ? targetOn(f.target) : DONE}</span>
      </p>
      <Progress path={path} today={today} />
      {search && (
        <div className="learn-search inline" data-coach="career">
          <p>
            <b>{SEARCH_THIS_WEEK}</b> {search}
          </p>
        </div>
      )}
    </li>
  )
}

/**
 * The Learn page (PRD v2.5 8, docs/design/2.5/learn.html): the person's learning paths, each with its progress, its
 * target date and this week's search step, and the learning log (#531), where a finished outcome can be offered as a
 * fact that waits for the person's OK. What to learn next (#532) leads it: the Skill coach's topics, ranked by code.
 */
export function LearnScreen({
  repo,
  rt,
  today: clock = () => new Date()
}: {
  repo: Repo
  rt?: Runtime
  today?: () => Date
}) {
  const s = useStore(learnStoreFor(repo))
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const today = localDay(clock())
  const going = s.paths.filter((p) => !pathDone(p))
  const done = s.paths.filter(pathDone)
  const add = useAddToLog(s, today)
  return (
    <main className="page learn">
      <PageHeader
        title={LEARN}
        lede={LEDE}
        actions={
          <Button onClick={add.open}>
            <Plus size={16} aria-hidden />
            {ADD_TO_LOG}
          </Button>
        }
      />
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {!s.loaded && !s.loadError && <p className="learn-sub">{READING}</p>}
      {s.loaded && <LearnNext s={s} rt={rt} />}
      {s.loaded &&
        !s.paths.length &&
        !s.topics.length &&
        (s.hasFits ? (
          <Empty
            title={NO_PATHS_TITLE}
            action={
              <a className="btn lg primary" href={coachChatHash('skill')}>
                {ASK_SKILL}
              </a>
            }
          >
            {NO_PATHS_BODY}
          </Empty>
        ) : (
          <Empty
            title={EMPTY_TITLE}
            action={
              <a className="btn lg primary" href="#/targets">
                {OPEN_JOBS}
              </a>
            }
          >
            {EMPTY_BODY}
          </Empty>
        ))}
      {going.length > 0 && (
        <Card title={PATHS} titleAs="h2" coach="skill">
          <ul className="learn-paths">
            {going.map((p) => (
              <PathLine key={p.id} path={p} s={s} today={today} />
            ))}
          </ul>
        </Card>
      )}
      {done.length > 0 && (
        <Card title={PATHS_DONE} titleAs="h2" coach="skill">
          <ul className="learn-paths">
            {done.map((p) => (
              <PathLine key={p.id} path={p} s={s} today={today} />
            ))}
          </ul>
        </Card>
      )}
      {s.loaded && <LearnLog s={s} onAdd={add.open} />}
      {add.drawer}
    </main>
  )
}
