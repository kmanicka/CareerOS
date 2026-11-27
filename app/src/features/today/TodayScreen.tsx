import { useEffect, useState } from 'react'
import type { Repo } from '../../model/repo'
import { Empty } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { nextActions, type Action } from './nextActions'
import { ADD_A_JOB, NOTHING_NEEDED, NO_JOBS, NO_JOBS_HINT, TODAY } from './copy'
import './today.css'

const hrefOf = (a: Action) =>
  a.kind === 'review-facts' ? '#/profile' : `#/targets/${encodeURIComponent(a.targetId ?? '')}`

/** What to do next, as a short list of links to where each thing is done. */
export function TodayScreen({ repo, today = () => new Date() }: { repo: Repo; today?: () => Date }) {
  const [state, setState] = useState<{ actions: Action[]; hasTargets: boolean } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [targets, recs, resumes, fits] = await Promise.all([
          repo.targets.all(),
          repo.records.all(),
          repo.resumes.all(),
          repo.fitReads.all()
        ])
        if (alive) {
          setFailed(false)
          setState({
            actions: nextActions(targets, recs, resumes, today().toISOString().slice(0, 10), fits),
            hasTargets: targets.length > 0
          })
        }
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="page today">
      <h1>{TODAY}</h1>
      {failed && <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />}
      {state && state.actions.length > 0 && (
        <ul className="plain-list today-list">
          {state.actions.map((a, i) => (
            <li key={`${a.kind}-${a.targetId}-${i}`}>
              <a className="today-item" href={hrefOf(a)}>
                {a.text}
              </a>
            </li>
          ))}
        </ul>
      )}
      {state && state.actions.length === 0 && state.hasTargets && <p className="lede">{NOTHING_NEEDED}</p>}
      {state && !state.hasTargets && (
        <Empty
          title={NO_JOBS}
          action={
            <a className="btn primary" href="#/targets">
              {ADD_A_JOB}
            </a>
          }
        >
          {NO_JOBS_HINT}
        </Empty>
      )}
    </main>
  )
}
