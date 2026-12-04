import { useEffect, useState } from 'react'
import { MoreVertical } from 'lucide-react'
import { useStore } from 'zustand'
import { localDay } from '../../domain/days'
import { pathFigures, pathWeeks, weekNow, type PathWeek } from '../../domain/paths'
import type { Repo } from '../../model/repo'
import type { LearningPath } from '../../model/types'
import { LEARN_LIMITS } from '../../runtime/limits'
import { LEARN_HASH, navigate, pathHash } from '../../router'
import { Button, Card, Field, Menu, MenuItem, PageHeader, Row, Rows, Tag, useToast, focusSoon } from '../../ui'
import { SaveError } from '../SaveError'
import { searchSteps } from '../chat'
import {
  ADD_LINK,
  ALL_DONE,
  CANCEL,
  CHANGE,
  CHANGE_HOURS,
  DONE,
  DONE_SO_FAR,
  FOR,
  GAP,
  HOURS_A_WEEK,
  HOURS_BAD,
  HOURS_HINT,
  JOBS_ASKING,
  LINK,
  LINK_BAD,
  LINK_HINT,
  LINK_TITLE,
  NEW_TAB,
  NO_JOBS,
  NO_RESOURCES,
  NO_SEARCH,
  PATH_GONE,
  PATH_GONE_BODY,
  READING,
  REMOVE_PATH,
  RESOURCES,
  RESOURCES_NOTE,
  SAVE,
  SAVE_LINK,
  SEARCH_STEP,
  STEPS,
  STEPS_SUB,
  TARGET_DATE,
  THE_PAGE_SAYS,
  TOO_MANY_LINKS,
  UNDO,
  addedByYou,
  fromClaude,
  hoursLeft,
  hoursWords,
  monthDay,
  moreFor,
  otherWeeks,
  pathRemoved,
  sentence,
  toward,
  weekSub,
  weekTitle
} from './copy'
import { Back, Progress } from './LearnScreen'
import { learnStoreFor, type LearnState } from './learnStore'
import './learn.css'

const jobHref = (id: string) => `#/targets/${encodeURIComponent(id)}`

/** One week: its steps with their hours and ticks, and beside them the week's search step, named in words. */
function Week({
  w,
  now,
  search,
  started,
  onTick
}: {
  w: PathWeek
  now: boolean
  search?: string
  started: boolean
  onTick: (stepId: string, done: boolean) => void
}) {
  const head = `learn-w${w.week}`
  return (
    <section className="learn-week" aria-labelledby={head}>
      <div className="learn-week-head">
        <h3 id={head}>{weekTitle(w.week, now)}</h3>
        <span className="learn-sub">{weekSub(w.from, w.to, w.hours)}</span>
      </div>
      <div className="learn-week-body">
        <ul className="learn-steps">
          {w.steps.map((st) => (
            <li key={st.id}>
              <label className={`learn-step${st.done ? ' done' : ''}`}>
                <input type="checkbox" checked={st.done} onChange={(e) => onTick(st.id, e.target.checked)} />
                <span className="learn-step-text">{st.text}</span>
                <span className="learn-step-hours">{hoursWords(st.hours)}</span>
              </label>
            </li>
          ))}
        </ul>
        {(search || started) && (
          <div className="learn-search" data-coach="career">
            <p className="learn-search-label">{SEARCH_STEP}</p>
            <p className="learn-search-text">{search ? sentence(search) : NO_SEARCH}</p>
          </div>
        )}
      </div>
    </section>
  )
}

/** Hours a week, and Change: a small form in place, checked before it saves. */
function Hours({ path, s }: { path: LearningPath; s: LearnState }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  if (!editing)
    return (
      <div className="learn-figure">
        <span className="learn-figure-label">{HOURS_A_WEEK}</span>
        <span className="learn-figure-value type-display">{path.hoursPerWeek}</span>
        <Button
          size="sm"
          aria-label={CHANGE_HOURS}
          data-focus="hours"
          onClick={() => {
            setText(String(path.hoursPerWeek))
            setBad(false)
            setEditing(true)
            focusSoon(() => document.querySelector<HTMLElement>('.learn-hours input'))
          }}
        >
          {CHANGE}
        </Button>
      </div>
    )
  const back = () => {
    setEditing(false)
    focusSoon(() => document.querySelector<HTMLElement>('[data-focus="hours"]'))
  }
  return (
    <form
      className="learn-figure learn-hours"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        const r = await s.setHours(path.id, text)
        if (r === 'bad') return setBad(true)
        if (r) back()
      }}
    >
      <Field
        label={HOURS_A_WEEK}
        value={text}
        onChange={setText}
        type="text"
        hint={HOURS_HINT}
        error={bad ? HOURS_BAD : undefined}
      />
      <div className="ui-actions">
        <Button size="sm" variant="primary" type="submit" disabled={s.busy}>
          {SAVE}
        </Button>
        <Button size="sm" variant="ghost" onClick={back}>
          {CANCEL}
        </Button>
      </div>
    </form>
  )
}

/** Add a link: an https:// address and an optional title, checked in place; nothing typed is lost. */
function AddLink({ path, s, onDone }: { path: LearningPath; s: LearnState; onDone: () => void }) {
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form
      className="learn-form"
      noValidate
      aria-label={ADD_LINK}
      onSubmit={async (e) => {
        e.preventDefault()
        const r = await s.addLink(path.id, { link, title })
        if (r === 'link') {
          setBad(true)
          focusSoon(() => document.querySelector<HTMLElement>('.learn-form input'))
        } else if (r === true) onDone()
      }}
    >
      <Field
        label={LINK}
        value={link}
        onChange={setLink}
        type="url"
        hint={LINK_HINT}
        error={bad ? LINK_BAD : undefined}
      />
      <Field label={LINK_TITLE} value={title} onChange={setTitle} />
      <div className="ui-actions">
        <Button size="sm" variant="primary" type="submit" disabled={s.busy}>
          {SAVE_LINK}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          {CANCEL}
        </Button>
      </div>
    </form>
  )
}

/**
 * A learning path's page (PRD v2.5 8.1, docs/design/2.5/learn.html frames 4 and 5): where it stands (hours done, hours a
 * week and the target date worked out from them), its steps by week with each week's search step beside them, what
 * it's for (the gap and the jobs that ask for it), and its resources. Remove is in the menu, with Undo.
 */
export function PathScreen({
  repo,
  id,
  today: clock = () => new Date()
}: {
  repo: Repo
  id: string
  today?: () => Date
}) {
  const s = useStore(learnStoreFor(repo))
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [others, setOthers] = useState(false)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const path = s.paths.find((p) => p.id === id)
  if (!s.loaded || !path)
    return (
      <main className="page learn" data-coach="skill">
        <Back />
        {s.loaded ? <PageHeader title={PATH_GONE} lede={PATH_GONE_BODY} /> : <p className="learn-sub">{READING}</p>}
      </main>
    )
  const today = localDay(clock())
  const f = pathFigures(path, today)
  const now = weekNow(path, today)
  const weeks = pathWeeks(path)
  const search = searchSteps(s.targets, Math.max(now, ...weeks.map((w) => w.week)))
  const started = search.length === 0
  // This week and the next are open; the rest fold away. A path past its weeks shows them all.
  const near = weeks.filter((w) => w.week === now || w.week === now + 1)
  const open = near.length ? near : weeks
  const folded = weeks.filter((w) => !open.includes(w))
  const jobs = path.targetIds.flatMap((t) => s.targets.find((x) => x.id === t) ?? [])
  const remove = async () => {
    const gone = await s.remove(path.id)
    if (!gone) return
    navigate(LEARN_HASH)
    toast.show(pathRemoved(gone.goal), {
      label: UNDO,
      run: () => void s.putBack(gone),
      focus: () => document.querySelector<HTMLElement>(`#content a[href="${pathHash(gone.id)}"]`)
    })
  }
  const week = (w: PathWeek) => (
    <Week
      key={w.week}
      w={w}
      now={w.week === now}
      search={search[w.week - 1]}
      started={started}
      onTick={(step, done) => void s.tick(path.id, step, done)}
    />
  )
  return (
    <main className="page learn" data-coach="skill">
      <Back />
      <PageHeader
        title={path.goal}
        lede={path.gap ? toward(path.gap, jobs.length, s.targets.length) : undefined}
        actions={
          // #531 adds "Add to the log" here, for this path.
          <Menu name={moreFor(path.goal)} label={<MoreVertical size={20} aria-hidden />}>
            <MenuItem danger onSelect={() => void remove()}>
              {REMOVE_PATH}
            </MenuItem>
          </Menu>
        }
      />
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <div className="ui-card" role="group" aria-label={DONE_SO_FAR}>
        <div className="learn-figures">
          <div className="learn-figure">
            <span className="learn-figure-label">{DONE_SO_FAR}</span>
            <Progress path={path} today={today} done={false} />
          </div>
          <Hours path={path} s={s} />
          <div className="learn-figure">
            <span className="learn-figure-label">{TARGET_DATE}</span>
            <span className="learn-figure-value type-display">{f.target ? monthDay(f.target) : DONE}</span>
            <span className="learn-sub">{f.target ? hoursLeft(f.hoursLeft, path.hoursPerWeek) : ALL_DONE}</span>
          </div>
        </div>
      </div>
      <Card title={STEPS} titleAs="h2">
        <p className="learn-sub">{STEPS_SUB}</p>
        {open.map(week)}
        {folded.length > 0 && (
          <details className="ui-card-explain" open={others} onToggle={(e) => setOthers(e.currentTarget.open)}>
            <summary>{otherWeeks(folded.map((w) => ({ week: w.week, done: w.steps.every((x) => x.done) })))}</summary>
            {others && folded.map(week)}
          </details>
        )}
      </Card>
      <Card title={FOR} titleAs="h2">
        {path.gap && (
          <Rows label={GAP}>
            <Row label={`“${path.gap}”`} />
          </Rows>
        )}
        {jobs.length ? (
          <ul className="learn-jobs" aria-label={JOBS_ASKING}>
            {jobs.map((t) => (
              <li key={t.id}>
                <a href={jobHref(t.id)}>
                  {t.company} <Tag>{t.status}</Tag>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="learn-sub">{NO_JOBS}</p>
        )}
      </Card>
      <Card
        title={RESOURCES}
        titleAs="h2"
        reassure={RESOURCES_NOTE}
        actions={
          !adding && (
            <Button size="sm" onClick={() => setAdding(true)}>
              {ADD_LINK}
            </Button>
          )
        }
      >
        {path.resources.length ? (
          <ul className="learn-resources">
            {path.resources.map((r) => (
              <li key={r.id} className="learn-resource">
                <a className="learn-resource-title" href={r.link} target="_blank" rel="noopener noreferrer">
                  {r.title ?? r.link} <span className="sr-only">{NEW_TAB}</span>
                </a>
                {r.title && <span className="learn-url">{r.link}</span>}
                {r.says && (
                  <blockquote className="learn-quote">
                    <span className="learn-quote-label">{THE_PAGE_SAYS}</span>“{r.says}”
                  </blockquote>
                )}
                <p className="learn-from">{r.from === 'you' ? addedByYou(r.added) : fromClaude(r.added)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="learn-sub">{NO_RESOURCES}</p>
        )}
        {adding &&
          (path.resources.length >= LEARN_LIMITS.resources ? (
            <p className="learn-sub">{TOO_MANY_LINKS}</p>
          ) : (
            <AddLink path={path} s={s} onDone={() => setAdding(false)} />
          ))}
      </Card>
    </main>
  )
}
