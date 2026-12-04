import { useEffect, useState, type ReactNode } from 'react'
import { localDay } from '../../domain/days'
import { COPIED_FOLLOW_UP_DAYS } from '../../domain/followUp'
import { isOfferReply } from '../../domain/drafts'
import { jobVerdict, openQuestions, type DealBreaker, type JobVerdict } from '../../domain/dealBreakers'
import { titleOf } from '../../domain/targets'
import { hasStarted } from '../../domain/firstNinety'
import { ConflictError } from '../../model/errors'
import type { Repo } from '../../model/repo'
import type { ConversationHead, Draft, FitRead, LearningPath, Plan, Prefs, Status, Target } from '../../model/types'
import { tickStep } from '../../model/learning'
import { pathDone, weekToShow } from '../../domain/paths'
import { YOUR_DATA_HASH, chatHash, jobChatHash, jobFollowUpHash, pathHash } from '../../router'
import { Button, Card, Checklist, Empty, Field, PageHeader, Row, Rows, Tag, announce, focusSoon } from '../../ui'
import { pathItems, tickPlan, weekPlans, type WeekPlan } from '../chat'
import { FromClaude } from '../inbox'
import type { Runtime } from '../../runtime/types'
import { LoadFailed } from '../LoadFailed'
import {
  BACK_ONE_THING,
  BREAK_BRIEFINGS,
  BREAK_TODAY_LINE,
  CHANGED_ELSEWHERE,
  CHECK_NAMES,
  PICK_UP_AGAIN,
  PICKED_UP,
  SAVE_FAILED,
  VERDICT_WORDS,
  actionWords,
  nextStepWords,
  onBreakUntil
} from '../messages'
import { justBack, onBreak } from '../../domain/pace'
import { SaveError } from '../SaveError'
import { logActivity } from '../../state/activity'
import { backupDue } from './backup'
import { doneCounts } from './done'
import { nextActions, type Action } from '../../domain/nextActions'
import { nextStep, type NextStep } from '../../domain/nextStep'
import {
  ADD_A_JOB,
  ANSWER,
  BACKUP,
  BACKUP_HINT,
  GO_TO_YOUR_DATA,
  NOT_NOW,
  DRAFT_FOLLOW_UP,
  DUE,
  FACTS,
  LEDE,
  NEXT_STEPS,
  NOTHING_NEEDED,
  NO_JOBS,
  NO_JOBS_HINT,
  OPEN_CONVERSATION,
  OPEN_PATH,
  PATH_KIND,
  OPEN_PROFILE,
  PLANS,
  QUESTIONS,
  QUESTIONS_HINT,
  TODAY,
  answerFor,
  draftFollowUpFor,
  factsWaiting,
  fromDeleted,
  inConversation,
  openConversation,
  openPath,
  pathWeek,
  DONE_HINT,
  DONE_SO_FAR,
  HIDE_DONE,
  JOBS_LIST,
  NOT_READ,
  RUNWAY,
  RUNWAY_BAD,
  RUNWAY_HINT,
  SAVE_RUNWAY,
  SHOW_DONE,
  STARTED,
  BEFORE_YOU_START,
  PLANS_ONGOING,
  copiedFollowUp,
  doneCount,
  runwayTo
} from './copy'
import './today.css'

const jobHref = (id: string | undefined) => `#/targets/${encodeURIComponent(id ?? '')}`
const hrefOf = (a: Action) => (a.kind === 'review-facts' ? '#/profile' : jobHref(a.targetId))
/** The steps a job's status and dates give: due now, whatever the tier. */
const DUE_KINDS: Action['kind'][] = ['follow-up', 'prepare', 'decide']
const RUNWAY_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * Notes the person copied for a job still to apply for, long enough ago to follow up (#210), oldest first. Each opens
 * the conversation it was made in, or the job's own conversation once that one is deleted.
 */
function copiedNotes(drafts: Draft[], heads: ConversationHead[], targets: Target[], today: Date) {
  const byId = new Map(targets.map((t) => [t.id, t]))
  const live = new Set(heads.map((h) => h.id))
  const out: CopiedNote[] = []
  for (const d of [...drafts].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!d.copiedOn || d.kind === 'follow-up' || d.kind === 'pitch' || isOfferReply(d.kind)) continue
    const t = byId.get(d.targetId)
    const days = (today.getTime() - new Date(`${d.copiedOn}T12:00:00`).getTime()) / 86_400_000
    if (t && t.status === 'To apply' && days >= COPIED_FOLLOW_UP_DAYS && !out.some((o) => o.target.id === t.id))
      out.push({ href: d.madeIn && live.has(d.madeIn.id) ? chatHash(d.madeIn.id) : jobChatHash(t.id), target: t })
  }
  return out
}
/** A job that is over asks nothing more. */
const OVER: Status[] = ['Accepted', 'Declined', 'Withdrawn', 'Skipped', 'Rejected']

/** One verdict for each job, by its id. */
type Verdicts = Map<string, JobVerdict>
/** The one next step of each job, by its id. */
type Steps = Map<string, NextStep>
/** A note the person copied for a job, and where to open its conversation. */
type CopiedNote = { href: string; target: Target }
/** A learning path on Today: the week it shows, and that week's steps with its search step. */
type TodayPath = { path: LearningPath; week: number; items: ReturnType<typeof pathItems> }
/** One of the Done so far counts. */
type DoneCount = { key: keyof typeof doneCount; n: number }

interface Loaded {
  targets: Target[]
  /** A job is Accepted: the search nudges stop (#361). */
  started: boolean
  actions: Action[]
  questions: { target: Target; asks: DealBreaker[] }[]
  plans: WeekPlan[]
  /** Learning paths not done yet, each with the week to show (#530): the path is what counts, not the plan it was. */
  paths: TodayPath[]
  unconfirmed: number
  verdicts: Verdicts
  /** From domain/nextStep.ts, the same as on Jobs and in its conversation. */
  next: Steps
  copied: CopiedNote[]
  done: DoneCount[]
  prefs: Prefs
  /** There is a record or a job, so a backup has something to keep. */
  hasData: boolean
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="today-section" aria-label={title}>
      <Card title={title} titleAs="h2">
        {children}
      </Card>
    </section>
  )
}

/** What to do next, in sections built from what is stored: what's due, questions, plans, facts and job steps. */
export function TodayScreen({
  repo,
  rt,
  today = () => new Date()
}: {
  repo: Repo
  /** From Claude (#534) saves an inbox job through it; without it the card is left out. */
  rt?: Runtime
  today?: () => Date
}) {
  const [state, setState] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [runway, setRunway] = useState('')
  const [runwayProblem, setRunwayProblem] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [
          targets,
          recs,
          resumes,
          reads,
          answers,
          direction,
          heads,
          plansStored,
          drafts,
          prefs,
          log,
          sources,
          contacts,
          pathsStored
        ] = await Promise.all([
          repo.targets.all(),
          repo.records.all(),
          repo.resumes.all(),
          repo.fitReads.all(),
          repo.answers(),
          repo.direction(),
          repo.chats.list(),
          repo.plans.all(),
          repo.drafts.all(),
          repo.prefs(),
          repo.activity.since(),
          repo.sources.all(),
          repo.contacts.all(),
          repo.learningPaths.all()
        ])
        // One verdict for each job, as on every screen (jobVerdict): a failed deal-breaker is a Skip here too.
        const now = today()
        const latest = new Map<string, FitRead>()
        for (const f of reads)
          if (!latest.has(f.targetId) || f.createdAt > latest.get(f.targetId)!.createdAt) latest.set(f.targetId, f)
        const verdicts = new Map(
          targets.map((t) => [t.id, jobVerdict(t, latest.get(t.id), recs, answers, direction, now)])
        )
        const day = localDay(now)
        const next = new Map(
          targets.map((t) => [
            t.id,
            nextStep({
              target: t,
              fit: latest.get(t.id),
              verdict: verdicts.get(t.id)!,
              contacts,
              records: recs,
              today: day
            })
          ])
        )
        const questions = targets
          .filter((t) => !OVER.includes(t.status))
          .map((t) => ({ target: t, asks: openQuestions(verdicts.get(t.id)!) }))
          .filter((q) => q.asks.length > 0)
        const plans = weekPlans(plansStored, heads, {
          records: recs,
          sources,
          targets,
          fits: latest,
          paths: pathsStored
        })
        const paths = [...pathsStored]
          .filter((p) => !pathDone(p))
          .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || (a.id < b.id ? -1 : 1))
          .flatMap((path): TodayPath[] => {
            const w = weekToShow(path, day)
            return w ? [{ path, week: w.week, items: pathItems(path, targets, w.steps) }] : []
          })
        // From the activity log, so removing a job or a conversation doesn't lower them; jobs read has no entry yet.
        const c = doneCounts(log)
        const done = (
          [
            ['confirmed', c.confirmed],
            ['read', new Set(reads.map((f) => f.targetId)).size],
            ['copied', c.copied],
            ['steps', c.steps],
            ['applied', c.applied],
            ['replied', c.replied],
            ['screens', c.screens]
          ] as const
        )
          .filter(([, n]) => n > 0)
          .map(([key, n]) => ({ key, n }))
        if (alive) {
          setFailed(false)
          // Once a job is Accepted the person has started: Today stops search nudges (#361). An offer still open
          // elsewhere keeps its "decide" line, since the employer is waiting for an answer.
          const started = hasStarted(targets)
          const actions = nextActions({ targets, records: recs, resumes, today: day, fits: reads, verdicts, contacts })
          setState({
            targets,
            started,
            actions: started ? actions.filter((a) => a.kind === 'decide') : actions,
            questions: started ? [] : questions,
            plans,
            paths,
            unconfirmed: recs.filter((r) => r.prov.review === 'unreviewed').length,
            verdicts,
            next,
            copied: started ? [] : copiedNotes(drafts, heads, targets, now),
            done,
            prefs,
            hasData: recs.length > 0 || targets.length > 0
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

  /** A tick here is the same saved change as a tick in the conversation; it is put back if the save fails. */
  const tick = async (wp: WeekPlan, item: string, done: boolean) => {
    if (!state) return
    const next = tickPlan(wp.plan, item, done, new Date().toISOString())
    const before = state
    const show = (plan: Plan, items?: WeekPlan['items']) => (s: Loaded | null) =>
      s && {
        ...s,
        plans: s.plans.map((p) => (p.plan.id === plan.id ? { ...p, plan, items: items ?? p.items } : p))
      }
    setState(
      show(
        next,
        wp.items.map((it) => (it.id === item ? { ...it, done } : it))
      )
    )
    setSaveError(null)
    try {
      const rev = await repo.plans.put(next)
      // The next tick saves over this one, so it carries the rev just written.
      setState(show({ ...next, rev }))
      await logActivity(repo, {
        kind: done ? 'plan-step-done' : 'plan-step-undone',
        ref: { collection: 'plans', id: next.id, part: item }
      })
    } catch (e) {
      setState(before)
      if (e instanceof ConflictError) {
        // Changed in another window: read everything again and say so.
        setSaveError(CHANGED_ELSEWHERE)
        setAttempt((n) => n + 1)
      } else setSaveError(SAVE_FAILED)
    }
  }

  /** A tick on a path's step: the same saved change as in Learn and in the conversation; put back if the save fails. */
  const tickPath = async (tp: TodayPath, step: string, done: boolean) => {
    if (!state) return
    const next = tickStep(tp.path, step, done, new Date().toISOString())
    const before = state
    const show = (path: LearningPath) => (s: Loaded | null) =>
      s && {
        ...s,
        paths: s.paths.map((p) =>
          p.path.id === path.id
            ? { ...p, path, items: p.items.map((it) => (it.id === step ? { ...it, done } : it)) }
            : p
        )
      }
    setState(show(next))
    setSaveError(null)
    try {
      const rev = await repo.learningPaths.put(next)
      setState(show({ ...next, rev }))
      await logActivity(repo, {
        kind: done ? 'plan-step-done' : 'plan-step-undone',
        ref: { collection: 'learningPaths', id: next.id, part: step }
      })
    } catch (e) {
      setState(before)
      if (e instanceof ConflictError) {
        setSaveError(CHANGED_ELSEWHERE)
        setAttempt((n) => n + 1)
      } else setSaveError(SAVE_FAILED)
    }
  }

  const byId = new Map(state?.targets.map((t) => [t.id, t]))
  const due = state?.actions.filter((a) => DUE_KINDS.includes(a.kind)) ?? []
  const facts = state?.actions.filter((a) => a.kind === 'review-facts') ?? []
  const closed = state?.actions.filter((a) => a.kind === 'after-no') ?? []
  const open = state?.started
    ? []
    : (state?.targets.filter((t) => !OVER.includes(t.status)).sort((x, y) => x.tier - y.tier) ?? [])
  const setPref = async (p: Partial<Prefs>) => {
    try {
      await repo.setPrefs(p)
      setState((s) => s && { ...s, prefs: { ...s.prefs, ...p } })
    } catch {
      setSaveError(SAVE_FAILED)
    }
  }
  const link = (a: Action) => (
    <a className="today-item" href={hrefOf(a)}>
      {actionWords(a)}
    </a>
  )
  const empty =
    state &&
    !due.length &&
    !state.questions.length &&
    !state.plans.length &&
    !state.paths.length &&
    !state.unconfirmed &&
    !open.length
  const day = localDay(today())

  // Take a break (#343): one quiet line and "Pick up again", and nothing else asks anything of the person.
  if (state && onBreak(state.prefs, day))
    return (
      <main className="page today">
        <PageHeader title={TODAY} lede={onBreakUntil(state.prefs.breakUntil!)} />
        <SaveError message={saveError} onDismiss={() => setSaveError(null)} />
        <p>{BREAK_TODAY_LINE}</p>
        <p className="hint">{BREAK_BRIEFINGS}</p>
        <div className="ui-actions">
          <Button
            onClick={() => {
              // The break view goes away: say so, and put the person at the top of Today (#463).
              announce(PICKED_UP)
              void setPref({ breakUntil: undefined, backFrom: day })
              focusSoon(() => document.querySelector<HTMLElement>('main.today h1'))
            }}
          >
            {PICK_UP_AGAIN}
          </Button>
        </div>
      </main>
    )
  // Quieter mode, or the day the person came back from a break: one thing at a time, no counts (#343).
  const quiet = !!state?.prefs.quiet
  const one = quiet || (!!state && justBack(state.prefs, day))
  const firstOnly = <T,>(xs: T[]) => (one ? xs.slice(0, 1) : xs)
  // One thing: the first section that has something, and only its first item.
  const sections = [
    (due.length > 0 || (state?.copied.length ?? 0) > 0) && 'due',
    (state?.questions.length ?? 0) > 0 && 'questions',
    (state?.plans.length ?? 0) + (state?.paths.length ?? 0) > 0 && 'plans',
    !!state?.unconfirmed && 'facts',
    open.length > 0 && 'jobs'
  ].filter(Boolean)
  const shows = (name: string) => !one || sections[0] === name
  const copiedShown = firstOnly(state?.copied ?? [])
  const dueShown = one && copiedShown.length ? [] : firstOnly(due)

  return (
    <main className="page today">
      <PageHeader title={TODAY} lede={LEDE} />
      {failed && <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />}
      <SaveError message={saveError} onDismiss={() => setSaveError(null)} />
      {one && state && justBack(state.prefs, day) && <p className="hint">{BACK_ONE_THING}</p>}
      {state?.started && <p className="hint">{STARTED}</p>}
      {state?.started && <p className="hint">{BEFORE_YOU_START}</p>}

      {/* What Claude found outside the page (PRD v2.5 5.3) comes first; on a break it waits (see above). */}
      {rt && <FromClaude repo={repo} rt={rt} today={today} onChange={() => setAttempt((n) => n + 1)} />}

      {shows('due') && (due.length > 0 || (state?.copied.length ?? 0) > 0) && (
        <Section title={DUE}>
          <Rows label={DUE}>
            {copiedShown.map(({ href, target: t }) => (
              <Row
                key={`copied-${t.id}`}
                label={
                  <a className="today-item" href={href}>
                    {copiedFollowUp(t.company)}
                  </a>
                }
              />
            ))}
            {dueShown.map((a, i) => {
              const t = a.targetId ? byId.get(a.targetId) : undefined
              // A follow-up on an application opens that job's conversation with the follow-up drafted.
              const draft = a.kind === 'follow-up' && t?.status === 'Applied'
              return (
                <Row
                  key={`${a.kind}-${a.targetId}-${i}`}
                  label={link(a)}
                  trailing={
                    draft &&
                    t && (
                      <a className="btn sm" href={jobFollowUpHash(t.id)} aria-label={draftFollowUpFor(titleOf(t))}>
                        {DRAFT_FOLLOW_UP}
                      </a>
                    )
                  }
                />
              )
            })}
          </Rows>
        </Section>
      )}

      {shows('questions') && state && state.questions.length > 0 && (
        <Section title={QUESTIONS}>
          <p className="hint">{QUESTIONS_HINT}</p>
          <Rows label={QUESTIONS}>
            {firstOnly(state.questions).map(({ target: t, asks }) => (
              <Row
                key={t.id}
                label={
                  <a className="today-item" href={jobHref(t.id)}>
                    {titleOf(t)}
                  </a>
                }
                trailing={
                  <a className="btn sm" href={jobHref(t.id)} aria-label={answerFor(titleOf(t))}>
                    {ANSWER}
                  </a>
                }
              >
                {asks.map((d) => `${CHECK_NAMES[d.check]}: ${d.asked}`).join(' · ')}
              </Row>
            ))}
          </Rows>
        </Section>
      )}

      {shows('plans') && state && state.plans.length + state.paths.length > 0 && (
        <Section title={state.plans.some((p) => p.plan.kind === 'first-90') ? PLANS_ONGOING : PLANS}>
          {firstOnly(state.plans).map((p) => (
            <div className="today-plan" key={p.plan.id}>
              <div className="ui-card-kind">{p.kind}</div>
              <h3 className="today-plan-title type-display">{p.title}</h3>
              <p className="hint">
                {p.conversationId === null ? fromDeleted(p.conversationTitle) : inConversation(p.conversationTitle)}
              </p>
              <Checklist
                label={p.title}
                onChange={(id, on) => void tick(p, id, on)}
                items={p.items.map((it) => ({
                  id: it.id,
                  label: it.label,
                  checked: it.done,
                  disabled: it.why !== undefined,
                  meanwhile: it.why ?? it.meanwhile
                }))}
              />
              {p.conversationId !== null && (
                <div className="ui-actions">
                  <a className="btn sm" href={chatHash(p.conversationId)} aria-label={openConversation(p.title)}>
                    {OPEN_CONVERSATION}
                  </a>
                </div>
              )}
            </div>
          ))}
          {(one && state.plans.length ? [] : firstOnly(state.paths)).map((p) => (
            <div className="today-plan" key={p.path.id}>
              <div className="ui-card-kind">{PATH_KIND}</div>
              <h3 className="today-plan-title type-display">{p.path.goal}</h3>
              <p className="hint">{pathWeek(p.week)}</p>
              <Checklist
                label={p.path.goal}
                onChange={(id, on) => void tickPath(p, id, on)}
                items={p.items.map((it) => ({ id: it.id, label: it.label, checked: it.done, meanwhile: it.meanwhile }))}
              />
              <div className="ui-actions">
                <a className="btn sm" href={pathHash(p.path.id)} aria-label={openPath(p.path.goal)}>
                  {OPEN_PATH}
                </a>
              </div>
            </div>
          ))}
        </Section>
      )}

      {shows('facts') && state && (state.unconfirmed > 0 || facts.length > 0) && (
        <Section title={FACTS}>
          {facts.length > 0 && (
            <Rows label={FACTS}>
              {facts.map((a, i) => (
                <Row key={`${a.targetId}-${i}`} label={link(a)} />
              ))}
            </Rows>
          )}
          {state.unconfirmed > 0 && <p>{factsWaiting(state.unconfirmed)}</p>}
          <div className="ui-actions">
            <a className="btn" href="#/profile">
              {OPEN_PROFILE}
            </a>
          </div>
        </Section>
      )}

      {shows('jobs') && open.length > 0 && (
        <Section title={NEXT_STEPS}>
          <Rows label={JOBS_LIST}>
            {firstOnly(open).map((t) => {
              const v = state!.verdicts.get(t.id)
              const step = state!.next.get(t.id)
              return (
                <Row
                  key={t.id}
                  label={
                    <a className="today-item" href={jobHref(t.id)}>
                      {titleOf(t)}
                    </a>
                  }
                  trailing={<Tag>{v?.verdict ? VERDICT_WORDS[v.verdict] : NOT_READ}</Tag>}
                >
                  {step ? nextStepWords(step, t) : t.nextStep}
                </Row>
              )
            })}
          </Rows>
          {/* A no is a quiet status, not a task (PRD 9.6). */}
          {(one ? [] : closed).map((a) => (
            <p key={a.targetId} className="hint">
              {actionWords(a)}
            </p>
          ))}
        </Section>
      )}

      {!one && state && backupDue(state.prefs, state.hasData, localDay(today())) && (
        <Section title={BACKUP}>
          <p>{BACKUP_HINT}</p>
          <div className="ui-actions">
            <a className="btn sm" href={YOUR_DATA_HASH}>
              {GO_TO_YOUR_DATA}
            </a>
            <Button variant="ghost" onClick={() => void setPref({ backupRemindFrom: localDay(today()) })}>
              {NOT_NOW}
            </Button>
          </div>
        </Section>
      )}

      {/* Quieter mode shows no counts: "Done so far" is left out (#343). */}
      {state &&
        !quiet &&
        (state.prefs.hideDone ? (
          <div className="ui-actions">
            <Button variant="ghost" onClick={() => void setPref({ hideDone: false })}>
              {SHOW_DONE}
            </Button>
          </div>
        ) : (
          <Section title={DONE_SO_FAR}>
            {state.done.length > 0 && (
              <ul className="today-done">
                {state.done.map((d) => (
                  <li key={d.key}>{doneCount[d.key](d.n)}</li>
                ))}
              </ul>
            )}
            {state.prefs.runway && <p>{runwayTo(state.prefs.runway)}</p>}
            <form
              className="today-runway"
              onSubmit={(e) => {
                e.preventDefault()
                const m = runway.trim()
                if (m && !RUNWAY_MONTH.test(m)) return setRunwayProblem(RUNWAY_BAD)
                setRunwayProblem(null)
                void setPref({ runway: m || undefined })
              }}
            >
              <Field
                label={RUNWAY}
                value={runway}
                onChange={setRunway}
                hint={runwayProblem ?? RUNWAY_HINT}
                placeholder="2027-03"
              />
              <Button type="submit">{SAVE_RUNWAY}</Button>
            </form>
            <p className="hint">{DONE_HINT}</p>
            <div className="ui-actions">
              <Button variant="ghost" onClick={() => void setPref({ hideDone: true })}>
                {HIDE_DONE}
              </Button>
            </div>
          </Section>
        ))}

      {empty && state.targets.length > 0 && <p className="lede">{NOTHING_NEEDED}</p>}
      {state && state.targets.length === 0 && (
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
