import { useEffect, useState } from 'react'
import type { Repo } from '../../model/repo'
import { Empty } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { nextActions, type Action } from './nextActions'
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
      <h1>Today</h1>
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
      {state && state.actions.length === 0 && state.hasTargets && <p className="lede">Nothing needs you right now.</p>}
      {state && !state.hasTargets && (
        <Empty
          title="Add a job you're aiming for"
          action={
            <a className="btn primary" href="#/targets">
              Add a job
            </a>
          }
        >
          Paste a link or the text of a posting, and CareerOS reads what it asks for.
        </Empty>
      )}
    </main>
  )
}
