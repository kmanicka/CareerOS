import { useEffect } from 'react'
import type { Topic } from '../../domain/learnNext'
import { navigate, pathHash } from '../../router'
import type { Runtime } from '../../runtime/types'
import { Avatar, Banner, Button, Card, StatusLine, Tag, focusSoon } from '../../ui'
import {
  ALL_PUT_ASIDE,
  EXPLAINING,
  GAP_SIZE,
  ASKING,
  LEARNABLE,
  MAKE_PATH,
  NEXT,
  NEXT_BY_CLAUDE,
  NEXT_BY_CODE,
  NEXT_REASSURE,
  NOT_NOW,
  OPEN_PATH,
  PATH_IN_PROGRESS,
  SKILL_COACH,
  STOP_EXPLAINING,
  TIME_TO_LEARN,
  WHY_WAITING,
  gapSize,
  jobsAsking,
  makePathFor,
  nextNoClaude,
  notNowFor,
  rankedFrom,
  timeToLearn
} from './copy'
import type { LearnState } from './learnStore'

/** The topics shown at once: Claude explains these three (PRD v2.5 8.3). */
const SHOWN = 3

/** A topic's reasons, drawn by code from the jobs that ask for it, its fit reads and its hours. */
function Reasons({ t, s }: { t: Topic; s: LearnState }) {
  const must = t.askers.filter((a) => a.must).length
  const fresh = t.askers.filter((a) => a.fresh).length
  const near = t.askers.find((a) => a.near)
  const job = near && s.targets.find((x) => x.id === near.targetId)
  return (
    <dl className="learn-why">
      <div>
        <dt>{ASKING}</dt>
        <dd>
          {jobsAsking(
            must,
            t.askers.length - must,
            t.of,
            job ? { company: job.company, stage: job.status } : undefined
          )}
        </dd>
      </div>
      <div>
        <dt>{GAP_SIZE}</dt>
        <dd>{gapSize(fresh, t.askers.length - fresh)}</dd>
      </div>
      <div>
        <dt>{TIME_TO_LEARN}</dt>
        <dd>{timeToLearn(t.hours, t.weeks, s.hoursPerWeek, !!t.pathId)}</dd>
      </div>
    </dl>
  )
}

/**
 * What to learn next, the Skill coach's card on Learn (PRD v2.5 8.3, docs/design/2.5/learn.html frames 1 and 7). Code
 * ranks the topics (domain/learnNext.ts) and draws each one's reasons at once; Claude only writes a short why for the
 * three shown, which code checks. Make a path saves a learning path for the topic; Not now puts it aside for now.
 * Topics only: never a course, a provider or a link.
 */
export function LearnNext({ s, rt }: { s: LearnState; rt?: Runtime }) {
  const shown = s.topics.filter((t) => !s.notNow.includes(t.key)).slice(0, SHOWN)
  const keys = shown.map((t) => t.key)
  useEffect(() => {
    if (rt && keys.length) void s.explain(rt, keys)
  }, [keys.join('\n'), s.explaining]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!s.topics.length) return null
  const words = s.words
  // The foot says Claude wrote the why only when a why it wrote is on screen.
  const saidByClaude = shown.some((t) => words?.why[t.key])
  const notNow = (i: number, key: string) => {
    s.setNotNow(key)
    // Focus moves to the topic that takes its place, or to the card's heading when none is left.
    focusSoon(
      () => document.querySelectorAll<HTMLElement>('[data-topic-act]')[i] ?? null,
      () => document.querySelector<HTMLElement>('[data-topic-act]'),
      () => document.querySelector<HTMLElement>('.learn-next .ui-card-title')
    )
  }
  const make = async (key: string) => {
    const id = await s.makePath(key)
    if (id) navigate(pathHash(id))
  }
  return (
    <Card
      kind={
        <span className="learn-coach">
          <Avatar initial="S" size="sm" />
          {SKILL_COACH}
        </span>
      }
      title={NEXT}
      titleAs="h2"
      coach="skill"
      className="learn-next"
    >
      {shown.length === 0 ? (
        <p className="learn-sub">{ALL_PUT_ASIDE}</p>
      ) : (
        <>
          <p className="learn-sub">{rankedFrom(shown[0].of, s.targets.length, s.hoursPerWeek)}</p>
          {s.explaining && (
            <StatusLine onStop={s.stopExplain} stopLabel={STOP_EXPLAINING}>
              {EXPLAINING}
            </StatusLine>
          )}
          {words?.by === 'code' && !words.stopped && rt && <Banner tone="info">{nextNoClaude(words.reason)}</Banner>}
          <ol className="learn-topics">
            {shown.map((t, i) => {
              const why = words?.why[t.key]
              const waiting = s.explaining && !words?.asked.includes(t.key)
              return (
                <li key={t.key} className="learn-topic">
                  <span className="learn-rank" aria-hidden>
                    {i + 1}
                  </span>
                  <div className="learn-topic-head">
                    <h3 className="learn-topic-title type-display">{t.text}</h3>
                    <Tag tone={t.pathId ? 'coach' : 'neutral'}>{t.pathId ? PATH_IN_PROGRESS : LEARNABLE}</Tag>
                  </div>
                  <Reasons t={t} s={s} />
                  {why ? (
                    <p className="learn-say">{why}</p>
                  ) : (
                    waiting && <p className="learn-say waiting">{WHY_WAITING}</p>
                  )}
                  <div className="ui-actions">
                    {t.pathId ? (
                      <a className="btn sm" href={pathHash(t.pathId)} data-topic-act>
                        {OPEN_PATH}
                      </a>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          aria-label={makePathFor(t.text)}
                          disabled={s.busy}
                          data-topic-act
                          onClick={() => void make(t.key)}
                        >
                          {MAKE_PATH}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={notNowFor(t.text)}
                          onClick={() => notNow(i, t.key)}
                        >
                          {NOT_NOW}
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
      {shown.length > 0 && (
        <>
          <p className="ui-card-reassure">{NEXT_REASSURE}</p>
          <p className="learn-foot">{saidByClaude ? NEXT_BY_CLAUDE : NEXT_BY_CODE}</p>
        </>
      )}
    </Card>
  )
}
