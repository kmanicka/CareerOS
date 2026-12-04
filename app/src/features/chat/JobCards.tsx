import { useRef, useState } from 'react'
import { Aside, Button, Card, Check, NextStep, Outcome, Row, Rows, Sentence, Tag, Verdict, focusSoon } from '../../ui'
import {
  SPONSOR_ASKED,
  SPONSOR_KEY,
  WORK_KEY,
  countYears,
  jobVerdict,
  type DealBreaker
} from '../../domain/dealBreakers'
import {
  acceptedInstead,
  answerIn,
  answerKey,
  degreeAnswer,
  isCredentialAsk,
  isDegreeAsk,
  isSoftAsk,
  mayNotBeNeeded,
  rolesPicked,
  standingOf,
  takesAdjustments,
  yearsField
} from '../../domain/eligibility'
import { labelOf } from '../../domain/labels'
import { titleOf } from '../../domain/targets'
import type { FitRead, GateAnswer, Id, Message, Rec, Requirement, Target } from '../../model/types'
import {
  ADJUSTMENTS_NOTE,
  CHOICES,
  DEGREE_ACCEPTED,
  DEGREE_CHOICES,
  SPONSOR_CHOICES,
  SPONSOR_HELP,
  SPONSOR_SAYS,
  WHY_SKIPS,
  employerCaused,
  ANSWER_WORDS,
  CAN_YOU_MEET,
  CHECK_NAMES,
  DEAL_BREAKERS,
  DEAL_BREAKER_KEPT,
  MET,
  NOT_ANSWERED,
  NOT_MET,
  STATUS_NOT_SET,
  SKIP_LINE,
  VERDICT_WORDS,
  dealBreakerNote,
  dealBreakerQuestion,
  WORK_HELP,
  dealBreakerReason,
  yearsFromPicked
} from '../messages'
import type { MessageActions } from './actions'
import { Chip, Gutter, numberer } from './Chip'
import { explainOf } from './glossary'
import {
  BATCH_KIND,
  CHANGE_ANSWER,
  FIT_KIND,
  GAPS,
  GENERAL,
  JOB_GONE,
  JOB_KIND,
  MUST_HAVES,
  MUST_HAVE_TAG,
  NEXT_STEP_LEAD,
  NICE_TAG,
  NICE_TO_HAVES,
  NO_REQUIREMENTS_YET,
  OPEN,
  QUESTION_GONE,
  QUESTION_KIND,
  READ_MY_FIT,
  RELATED_WORK,
  REMOVE,
  REPLY_WORDS,
  TAILOR,
  TALK_ABOUT,
  UNDO,
  answerTo,
  batchLeft,
  batchNotRead,
  batchTitle,
  jobRemoved,
  openFit,
  openJob,
  removeJob,
  tailorFor,
  talkAbout,
  undoRemove,
  youSaid,
  GAP_KINDS,
  MAY_NOT_NEED,
  CREDENTIAL_CHECKS,
  MAY_NOT_NEED_LINE,
  NEEDS_SPONSOR,
  NO_SPONSOR_NEEDED,
  QUESTIONS_KIND,
  SPONSORSHIP,
  changeAnswerTo,
  questionsTitle,
  stillCare,
  BATCH_GROUPS,
  BATCH_REASSURE,
  NEXT_LEAD,
  TOP_GAP,
  jobsGone,
  openJobIn,
  CONTINUE,
  LEAVE_IT,
  RUN_KIND,
  RUN_OUTDATED,
  RUN_WAITING,
  START_AGAIN,
  runFinished,
  runGoing,
  runLeft,
  runPaused,
  WORK_QUESTIONS_KIND,
  WORK_ASKED,
  BATCH_ANSWER_NOTE,
  BATCH_QUESTIONS_KIND,
  BATCH_QUESTIONS_TITLE,
  DEGREE_QUESTION,
  GAP_ANSWER_KEPT,
  NO_ROLES,
  ROLES_QUESTION,
  USE_ROLES,
  forJobs
} from './copy'
import { listOf } from './skill'
import { READ_JOBS, jobsOf } from './readJobs'
import { nextStepOf, readRestsOn } from './job'

/** A control inside this card, found again after the screen is drawn. Keys are made from ids and fixed words. */
const inCard = (root: HTMLElement | null, key: string) => () =>
  [...(root?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])].find((el) => el.dataset.focus === key)

/** The one verdict for the job, as every screen shows it: deal-breakers first, then the latest read. */
const verdictOf = (t: Target, a: Pick<MessageActions, 'fits' | 'records' | 'answers' | 'direction' | 'today'>) =>
  jobVerdict(t, a.fits.get(t.id), a.records, a.answers, a.direction, a.today)

/** A job removed from a card: it says so, and Undo puts it back while this session holds what was removed. */
function Gone({ kind, targetId, a }: { kind: string; targetId: Id; a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const title = a.undoable.get(targetId)
  return (
    <div ref={ref}>
      <Card
        kind={kind}
        title={JOB_GONE}
        actions={
          title ? (
            <Button
              data-focus={`undo:${targetId}`}
              aria-label={undoRemove(title)}
              disabled={a.busy}
              onClick={() => {
                a.onUndoRemove(targetId)
                focusSoon(() => document.querySelector<HTMLElement>(`[data-focus="open:${targetId}"]`))
              }}
            >
              {UNDO}
            </Button>
          ) : undefined
        }
      >
        {title && <p className="chat-meta">{jobRemoved(title)}</p>}
      </Card>
    </div>
  )
}

/**
 * The Job card: company, role, where and pay, and what the posting asks for, drawn live from the saved job. In the job's
 * own conversation it offers Read my fit; anywhere else, Talk about this job.
 */
export function JobCard({ targetId, a }: { targetId: Id; a: MessageActions }) {
  const t = a.targets.get(targetId)
  if (!t) return <Gone kind={JOB_KIND} targetId={targetId} a={a} />
  const title = titleOf(t)
  const must = t.requirements.filter((r) => r.tier === 'gate' || r.tier === 'core')
  const nice = t.requirements.filter((r) => r.tier === 'listed')
  const where = [t.location, t.pay].filter(Boolean).join(' · ')
  return (
    <Card
      kind={JOB_KIND}
      title={title}
      className="chat-job"
      {...explainOf('job')}
      actions={
        <>
          {a.jobId === targetId ? (
            <Button variant="primary" disabled={a.busy} onClick={() => a.onReadFit(targetId)}>
              {READ_MY_FIT}
            </Button>
          ) : (
            <Button variant="primary" aria-label={talkAbout(title)} onClick={() => a.onTalk(targetId)}>
              {TALK_ABOUT}
            </Button>
          )}
          <Button data-focus={`open:${targetId}`} aria-label={openJob(title)} onClick={() => a.onOpenJob(targetId)}>
            {OPEN}
          </Button>
          <Button
            variant="ghost"
            disabled={a.busy}
            aria-label={removeJob(title)}
            onClick={() => {
              a.onRemoveJob(targetId)
              focusSoon(() => document.querySelector<HTMLElement>(`[data-focus="undo:${targetId}"]`))
            }}
          >
            {REMOVE}
          </Button>
        </>
      }
    >
      {where && <p className="chat-meta">{where}</p>}
      {must.length + nice.length === 0 && <p>{NO_REQUIREMENTS_YET}</p>}
      {must.length > 0 && (
        <Rows label={MUST_HAVES}>
          {must.map((r) => (
            <Row key={r.id} label={r.text} trailing={<Tag tone="outline">{MUST_HAVE_TAG}</Tag>} />
          ))}
        </Rows>
      )}
      {nice.length > 0 && (
        <Rows label={NICE_TO_HAVES}>
          {nice.map((r) => (
            <Row key={r.id} label={r.text} trailing={<Tag>{NICE_TAG}</Tag>} />
          ))}
        </Rows>
      )}
    </Card>
  )
}

type Ask = 'work' | 'place' | 'years' | 'pay' | 'sponsor' | 'must'

/** What a question asks, from the job as it is now; null when the job no longer asks it. */
function questionOf(
  t: Target,
  check: Ask,
  key: string,
  a: MessageActions
): { title: string; sub?: string; help?: string; ask: string } | null {
  if (check === 'must') {
    const req = t.requirements.find((r) => answerKey(r) === key)
    return req ? { title: req.text, ask: CAN_YOU_MEET } : null
  }
  const d = verdictOf(t, a).dealBreakers.find((x) => x.key === key)
  return d ? dealBreakerQuestion(d, t.company) : null
}

/**
 * One question for one job: Yes, Yes with adjustments or No (sponsorship is Yes or No), or what the person said and
 * Change your answer. The answer is drawn live, so a change anywhere shows here.
 */
function QuestionItem({
  msgId,
  t,
  check,
  k,
  a,
  jobs
}: {
  msgId: Id
  t: Target
  check: Exclude<Ask, 'years'>
  k: string
  a: MessageActions
  /** In a batch's questions: every job this question is for, named under it. One answer counts for all of them. */
  jobs?: Target[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [changing, setChanging] = useState(false)
  const q = questionOf(t, check, k, a)
  if (!q) return <p>{QUESTION_GONE}</p>
  const req = check === 'must' ? t.requirements.find((r) => answerKey(r) === k) : undefined
  const said = answerIn(a.answers, k, t.id)
  // "Yes, with adjustments" is for one job only, so a question for several jobs is Yes or No. It means something only
  // for place, office days, travel and other must-haves; work, sponsorship and pay are Yes or No (#430).
  const adjustable = check === 'place' || (check === 'must' && !!req && takesAdjustments(req.text))
  const choices: GateAnswer[] = adjustable && !(jobs && jobs.length > 1) ? CHOICES : SPONSOR_CHOICES
  return (
    <div ref={ref} className="chat-question" role="group" aria-label={q.title}>
      <p className="chat-question-title">{q.title}</p>
      {jobs && <p className="chat-meta">{forJobs(listOf(jobs.map((j) => j.company)))}</p>}
      {q.sub && <p className="chat-meta">{q.sub}</p>}
      {q.help && <p className="chat-meta">{q.help}</p>}
      {check === 'sponsor' && <p className="chat-meta">{SPONSOR_HELP}</p>}
      {said && !changing ? (
        <div className="ui-actions">
          <span>{youSaid(ANSWER_WORDS[said.answer])}</span>
          <Button
            data-focus="change"
            size="sm"
            disabled={a.busy}
            aria-label={changeAnswerTo(q.title)}
            onClick={() => setChanging(true)}
          >
            {CHANGE_ANSWER}
          </Button>
        </div>
      ) : (
        <>
          {q.ask !== q.title && <p>{q.ask}</p>}
          <div className="ui-actions">
            {choices.map((c, i) => (
              <Button
                key={c}
                variant={i === 0 ? 'primary' : undefined}
                disabled={a.busy}
                aria-label={answerTo(ANSWER_WORDS[c], q.title)}
                onClick={() => {
                  setChanging(false)
                  a.onAnswer(msgId, t.id, check, k, c)
                  focusSoon(inCard(ref.current, 'change'))
                }}
              >
                {ANSWER_WORDS[c]}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Question for you: one deal-breaker or must-have the profile doesn't show (PRD 9.9), from before questions were asked
 * together. Kept so older conversations still show their questions; years of experience are no longer asked.
 */
export function QuestionCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { targetId: Id; check: Ask; key: string }
  a: MessageActions
}) {
  const t = a.targets.get(card.targetId)
  if (!t || card.check === 'years')
    return (
      <Card kind={QUESTION_KIND}>
        <p>{!t ? JOB_GONE : QUESTION_GONE}</p>
      </Card>
    )
  return (
    <Card kind={QUESTION_KIND} title={titleOf(t)} {...explainOf('question')}>
      <QuestionItem msgId={msg.id} t={t} check={card.check} k={card.key} a={a} />
      <p className="chat-meta">{DEAL_BREAKER_KEPT}</p>
    </Card>
  )
}

/**
 * Questions for you: every deal-breaker and must-have a job needs answered, asked together, once (PRD 9.9). Answers
 * carry over to other jobs, except Yes with adjustments, which is for this job only and never asked about.
 */
export function QuestionsCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { targetId: Id; targetIds?: Id[]; items: { check: Exclude<Ask, 'years'>; key: string }[] }
  a: MessageActions
}) {
  if (card.targetIds) return <BatchQuestions msg={msg} card={{ ...card, targetIds: card.targetIds }} a={a} />
  const t = a.targets.get(card.targetId)
  if (!t) return <Gone kind={QUESTIONS_KIND} targetId={card.targetId} a={a} />
  return (
    <Card kind={QUESTIONS_KIND} title={questionsTitle(t.company)} {...explainOf('questions')}>
      <div className="chat-questions">
        {card.items.map((x) => (
          <QuestionItem key={x.key} msgId={msg.id} t={t} check={x.check} k={x.key} a={a} />
        ))}
      </div>
      <p className="chat-meta">{DEAL_BREAKER_KEPT}</p>
      <p className="chat-meta">{ADJUSTMENTS_NOTE}</p>
    </Card>
  )
}

/**
 * A batch's questions (PRD 9.9, `batchQuestions`): each unknown deal-breaker across several jobs, asked once, naming
 * the jobs it is for, drawn live. One answer counts for every job it names; work authorisation and sponsorship are one
 * question for all of them.
 */
function BatchQuestions({
  msg,
  card,
  a
}: {
  msg: Message
  card: { targetIds: Id[]; items: { check: Exclude<Ask, 'years'>; key: string }[] }
  a: MessageActions
}) {
  const jobs = card.targetIds.map((id) => a.targets.get(id)).filter((t): t is Target => t !== undefined)
  // The jobs that still ask each question, as they are now.
  const asking = (check: Exclude<Ask, 'years'>, key: string) =>
    jobs.filter((t) =>
      check === 'must'
        ? t.requirements.some((r) => answerKey(r) === key)
        : verdictOf(t, a).dealBreakers.some((d) => d.key === key)
    )
  return (
    <Card kind={BATCH_QUESTIONS_KIND} title={BATCH_QUESTIONS_TITLE} {...explainOf('questions')}>
      <div className="chat-questions">
        {card.items.map((x) => {
          const these = asking(x.check, x.key)
          return these.length ? (
            <QuestionItem key={x.key} msgId={msg.id} t={these[0]} check={x.check} k={x.key} a={a} jobs={these} />
          ) : (
            <p key={x.key}>{QUESTION_GONE}</p>
          )
        })}
      </div>
      <p className="chat-meta">{BATCH_ANSWER_NOTE}</p>
      <p className="chat-meta">{DEAL_BREAKER_KEPT}</p>
    </Card>
  )
}

/** One of Getting started's work permit questions: Yes or No, or what the person said and Change your answer. */
function WorkQuestion({ check, a }: { check: 'work' | 'sponsor'; a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const [changing, setChanging] = useState(false)
  const title = check === 'work' ? WORK_ASKED : SPONSOR_ASKED
  const said = answerIn(a.answers, check === 'work' ? WORK_KEY : SPONSOR_KEY)
  return (
    <div ref={ref} className="chat-question" role="group" aria-label={title}>
      <p className="chat-question-title">{title}</p>
      {check === 'work' && <p className="chat-meta">{WORK_HELP}</p>}
      {check === 'sponsor' && <p className="chat-meta">{SPONSOR_HELP}</p>}
      {said && !changing ? (
        <div className="ui-actions">
          <span>{youSaid(ANSWER_WORDS[said.answer])}</span>
          <Button
            data-focus="change"
            size="sm"
            disabled={a.busy}
            aria-label={changeAnswerTo(title)}
            onClick={() => setChanging(true)}
          >
            {CHANGE_ANSWER}
          </Button>
        </div>
      ) : (
        <div className="ui-actions">
          {SPONSOR_CHOICES.map((c, i) => (
            <Button
              key={c}
              variant={i === 0 ? 'primary' : undefined}
              disabled={a.busy}
              aria-label={answerTo(ANSWER_WORDS[c], title)}
              onClick={() => {
                setChanging(false)
                a.onWorkAnswer(check, c)
                focusSoon(inCard(ref.current, 'change'))
              }}
            >
              {ANSWER_WORDS[c]}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Getting started's work permit questions (PRD 6.2, 9.9): work authorization in the US and sponsorship, asked once with no job and drawn live from the answers, which every job's fit read then uses.
 */
export function WorkQuestionsCard({ a }: { a: MessageActions }) {
  return (
    <Card kind={WORK_QUESTIONS_KIND} {...explainOf('work-questions')}>
      <div className="chat-questions">
        <WorkQuestion check="work" a={a} />
        <WorkQuestion check="sponsor" a={a} />
      </div>
      <p className="chat-meta">{DEAL_BREAKER_KEPT}</p>
    </Card>
  )
}

function DealBreakerRow({ d }: { d: DealBreaker }) {
  return (
    <Row
      label={CHECK_NAMES[d.check]}
      trailing={
        d.state === 'unknown' ? (
          <Tag>{NOT_ANSWERED}</Tag>
        ) : (
          <Outcome met={d.state === 'met'}>{d.state === 'met' ? MET : NOT_MET}</Outcome>
        )
      }
    >
      {dealBreakerNote(d)}
    </Row>
  )
}

/**
 * A licence or clearance must-have (PRD 6.5, 9.9): Met or Not met, read against the status the person gave the
 * credential, with that credential's chip. One not answered yet says so.
 */
function CredentialRow({ r, fit, a }: { r: Requirement; fit: FitRead; a: MessageActions }) {
  const item = fit.items.find((i) => i.requirementId === r.id)
  const standing = item ? standingOf(item.recordIds, a.records) : undefined
  const waiting = fit.asks?.includes(r.id) ?? false
  return (
    <Row
      label={r.text}
      trailing={
        <>
          {standing?.state === 'unset' && <Tag tone="outline">{STATUS_NOT_SET}</Tag>}
          {waiting ? (
            <Tag>{NOT_ANSWERED}</Tag>
          ) : (
            <Outcome met={item?.result === 'met'}>{item?.result === 'met' ? MET : NOT_MET}</Outcome>
          )}
        </>
      }
    >
      {standing && <Chip id={standing.id} a={a} />}
      {standing?.state === 'not-held' && item?.note && <span> {item.note}</span>}
    </Row>
  )
}

type Position = Extract<Rec, { kind: 'position' }>

/**
 * A gap's own question on the Fit read card (PRD 9.7), kept for this job only and never sent to Claude: for a degree,
 * whether the person's experience is usually accepted in its place; for years in a field, which of their roles count.
 * Neither changes the verdict.
 */
function GapQuestion({ t, r, a }: { t: Target; r: Requirement; a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const [changing, setChanging] = useState(false)
  const picked = rolesPicked(r, a.answers, t.id)
  const [chosen, setChosen] = useState<Id[]>(() => picked ?? [])
  const roles = a.records.filter((x): x is Position => x.kind === 'position' && x.prov.review !== 'rejected')
  const change = (title: string) => (
    <Button
      data-focus="change"
      size="sm"
      disabled={a.busy}
      aria-label={changeAnswerTo(title)}
      onClick={() => {
        setChosen(picked ?? [])
        setChanging(true)
      }}
    >
      {CHANGE_ANSWER}
    </Button>
  )
  if (isDegreeAsk(r)) {
    const said = degreeAnswer(r, a.answers, t.id)
    if (said && !changing)
      return (
        <span ref={ref} className="ui-actions">
          <span>{said.answer === 'yes' ? DEGREE_ACCEPTED : youSaid(ANSWER_WORDS[said.answer])}</span>
          {change(DEGREE_QUESTION)}
        </span>
      )
    return (
      <span ref={ref} className="chat-question" role="group" aria-label={DEGREE_QUESTION}>
        <span className="chat-question-title">{DEGREE_QUESTION}</span>
        <span className="ui-actions">
          {DEGREE_CHOICES.map((c) => (
            <Button
              key={c}
              size="sm"
              disabled={a.busy}
              aria-label={answerTo(ANSWER_WORDS[c], DEGREE_QUESTION)}
              onClick={() => {
                setChanging(false)
                a.onGapAnswer(t.id, r.id, c)
                focusSoon(inCard(ref.current, 'change'))
              }}
            >
              {ANSWER_WORDS[c]}
            </Button>
          ))}
        </span>
        <span className="chat-meta">{GAP_ANSWER_KEPT}</span>
      </span>
    )
  }
  if (!yearsField(r)) return null
  if (picked && !changing)
    return (
      <span ref={ref} className="ui-actions">
        <span>{yearsFromPicked(countYears(a.records, a.today, picked).years)}</span>
        {change(ROLES_QUESTION)}
      </span>
    )
  return (
    <span ref={ref} className="chat-question" role="group" aria-label={ROLES_QUESTION}>
      <span className="chat-question-title">{ROLES_QUESTION}</span>
      {roles.length === 0 ? (
        <span className="chat-meta">{NO_ROLES}</span>
      ) : (
        <>
          {roles.map((p) => (
            <Check
              key={p.id}
              label={labelOf(p)}
              checked={chosen.includes(p.id)}
              onChange={(on) => setChosen((c) => (on ? [...c, p.id] : c.filter((id) => id !== p.id)))}
            />
          ))}
          <span className="ui-actions">
            <Button
              size="sm"
              variant="primary"
              disabled={a.busy || chosen.length === 0}
              onClick={() => {
                setChanging(false)
                a.onGapAnswer(t.id, r.id, 'yes', chosen)
                focusSoon(inCard(ref.current, 'change'))
              }}
            >
              {USE_ROLES}
            </Button>
          </span>
          <span className="chat-meta">{GAP_ANSWER_KEPT}</span>
        </>
      )}
    </span>
  )
}

/**
 * The skip line under a Skip (PRD principle 5): the employer's cause when it is theirs; the fixed line on the first Skip
 * in a conversation; folded into "Why skips aren't about you" on later ones.
 */
export function SkipLine({ employer, first }: { employer: boolean; first: boolean }) {
  if (employer) return null
  if (first) return <Aside>{SKIP_LINE}</Aside>
  return (
    <details className="chat-why-skip">
      <summary>{WHY_SKIPS}</summary>
      <p>{SKIP_LINE}</p>
    </details>
  )
}

/**
 * The Fit read card, in PRD 6.5 order: the three deal-breakers, what the posting says about sponsorship with its words,
 * any phrases that may not be needed for the job, then the verdict, the reason, up to three gaps and the next step.
 * Years and degrees are gaps, never a Skip. Everything is drawn live; Skip is neutral, never red.
 */
export function FitCard({ targetId, first = true, a }: { targetId: Id; first?: boolean; a: MessageActions }) {
  const t = a.targets.get(targetId)
  if (!t) return <Gone kind={FIT_KIND} targetId={targetId} a={a} />
  const title = titleOf(t)
  const v = verdictOf(t, a)
  const { dealBreakers: all, failed, verdict } = v
  const dbs = all.filter((d) => d.check !== 'sponsor')
  const sponsor = all.find((d) => d.check === 'sponsor')
  const fit = a.fits.get(targetId) ?? null
  const rests = fit ? readRestsOn(fit, a.records).slice(0, 3) : []
  const items = new Map(fit?.items.map((i) => [i.requirementId, i]))
  const notNeeded = t.requirements.filter(mayNotBeNeeded)
  const credentialAsks = fit ? t.requirements.filter((r) => isCredentialAsk(r) && !mayNotBeNeeded(r)) : []
  // A degree the person said their experience is accepted in place of is never the top gap (PRD 9.7).
  const accepted = (r: Requirement) => (acceptedInstead(r, a.answers, t.id) ? 1 : 0)
  const gaps =
    fit && !failed
      ? fit.gaps
          .map((id) => t.requirements.find((r) => r.id === id))
          .filter((r): r is Requirement => r !== undefined && !mayNotBeNeeded(r))
          .sort((x, y) => accepted(x) - accepted(y))
          .slice(0, 3)
      : []
  const live = verdict && verdict !== 'skip'
  const employer = employerCaused(failed)
  const next = nextStepOf(t, v, fit, { contacts: a.contacts, records: a.records, today: a.today })
  const draft = next.draft === 'draft-follow-up' || live ? next.draft : undefined
  return (
    <Card
      kind={FIT_KIND}
      title={title}
      className="chat-fit"
      {...explainOf('fit')}
      actions={
        <>
          <Button aria-label={openFit(title)} onClick={() => a.onOpenJob(targetId)}>
            {OPEN}
          </Button>
          {live && (
            <Button aria-label={tailorFor(title)} onClick={() => a.onTailor(targetId)}>
              {TAILOR}
            </Button>
          )}
          {live && gaps.length > 0 && (
            <Button disabled={a.busy} onClick={() => a.onAsk('ask-skill-gap')}>
              {REPLY_WORDS['ask-skill-gap']}
            </Button>
          )}
        </>
      }
    >
      {dbs.length > 0 && (
        <section className="chat-fit-part" aria-label={DEAL_BREAKERS}>
          <h4>{DEAL_BREAKERS}</h4>
          <Rows label={DEAL_BREAKERS}>
            {dbs.map((d) => (
              <DealBreakerRow key={d.check} d={d} />
            ))}
          </Rows>
        </section>
      )}
      {sponsor && sponsor.check === 'sponsor' && (
        <section className="chat-fit-part" aria-label={SPONSORSHIP}>
          <h4>{SPONSORSHIP}</h4>
          <Rows label={SPONSORSHIP}>
            <Row
              label={SPONSOR_SAYS[sponsor.says]}
              trailing={sponsor.state === 'unknown' ? <Tag>{NOT_ANSWERED}</Tag> : undefined}
            >
              {sponsor.quote && <q className="chat-quote">{sponsor.quote}</q>}
              {sponsor.answer && (sponsor.answer === 'yes' ? NEEDS_SPONSOR : NO_SPONSOR_NEEDED)}
            </Row>
          </Rows>
        </section>
      )}
      {fit && credentialAsks.length > 0 && (
        <section className="chat-fit-part" aria-label={CREDENTIAL_CHECKS}>
          <h4>{CREDENTIAL_CHECKS}</h4>
          <Rows label={CREDENTIAL_CHECKS}>
            {credentialAsks.map((r) => (
              <CredentialRow key={r.id} r={r} fit={fit} a={a} />
            ))}
          </Rows>
          {credentialAsks.some((r) => fit.items.find((i) => i.requirementId === r.id)?.result !== 'met') && (
            <div className="row-start">
              <Button disabled={a.busy} onClick={() => a.onAsk('add-credential')}>
                {REPLY_WORDS['add-credential']}
              </Button>
            </div>
          )}
        </section>
      )}
      {notNeeded.length > 0 && (
        <section className="chat-fit-part" aria-label={MAY_NOT_NEED}>
          <h4>{MAY_NOT_NEED}</h4>
          <Rows label={MAY_NOT_NEED}>
            {notNeeded.map((r) => (
              <Row key={r.id} label={r.text} />
            ))}
          </Rows>
          <p className="chat-meta">{MAY_NOT_NEED_LINE}</p>
        </section>
      )}
      {verdict && (
        // The verdict is a heading under the card's title, so a screen reader can jump to it (#438).
        <h4 className="chat-verdict">
          <Verdict tone={verdict === 'skip' ? 'neutral' : 'positive'}>{VERDICT_WORDS[verdict]}</Verdict>
        </h4>
      )}
      {verdict === 'skip' && <SkipLine employer={employer} first={first} />}
      {failed ? (
        <p>{dealBreakerReason(failed)}</p>
      ) : fit && verdict ? (
        <p>
          <Sentence
            gutter={rests.length ? <Gutter ids={rests.map((r) => r.id)} num={numberer()} a={a} /> : GENERAL}
            general={rests.length === 0}
            facts={
              rests.length ? (
                <>
                  {rests.map((r) => (
                    <Chip key={r.id} id={r.id} a={a} />
                  ))}
                </>
              ) : undefined
            }
          >
            {fit.reason}
          </Sentence>
        </p>
      ) : null}
      {gaps.length > 0 && (
        <section className="chat-fit-part" aria-label={GAPS}>
          <h4>{GAPS}</h4>
          <Rows label={GAPS}>
            {gaps.map((r) => {
              const res = items.get(r.id)?.result
              return (
                <Row
                  key={r.id}
                  label={r.text}
                  trailing={
                    <>
                      {r.tier === 'listed' ? <Tag>{NICE_TAG}</Tag> : <Tag tone="outline">{MUST_HAVE_TAG}</Tag>}
                      {isSoftAsk(r) ? (
                        <Tag>{GAP_KINDS.role}</Tag>
                      ) : (
                        (res === 'partly' || res === 'transferable') && <Tag tone="coach">{RELATED_WORK}</Tag>
                      )}
                    </>
                  }
                >
                  {(isDegreeAsk(r) || yearsField(r)) && <GapQuestion t={t} r={r} a={a} />}
                </Row>
              )
            })}
          </Rows>
        </section>
      )}
      <NextStep
        lead={NEXT_STEP_LEAD}
        actions={
          draft ? (
            <Button variant="primary" disabled={a.busy} onClick={() => a.onAsk(draft)}>
              {REPLY_WORDS[draft]}
            </Button>
          ) : verdict === 'skip' ? (
            <Button
              disabled={a.busy}
              onClick={() => (a.jobId === targetId ? a.onAsk('draft-informational') : a.onTalk(targetId))}
            >
              {stillCare(t.company)}
            </Button>
          ) : !verdict && !failed ? (
            <Button variant="primary" disabled={a.busy} onClick={() => a.onReadFit(targetId)}>
              {READ_MY_FIT}
            </Button>
          ) : undefined
        }
      >
        {next.text}
      </NextStep>
    </Card>
  )
}

type Group = keyof typeof BATCH_GROUPS
type BatchCardData = { total: number; tried: number; targetIds: Id[]; stopped?: boolean }
/** What the Batch summary draws from: the jobs, their reads and what the verdict and next step read. */
export type BatchView = Pick<
  MessageActions,
  'targets' | 'fits' | 'records' | 'answers' | 'direction' | 'today' | 'contacts' | 'firstSkip' | 'onTalk'
>

/** The Batch summary under Jobs' Paste many (#302): the same card, with no conversation around it. */
export function BatchSummary({ card, view }: { card: BatchCardData; view: Omit<BatchView, 'firstSkip'> }) {
  return <BatchCard msg={{ id: 'jobs' }} card={card} a={{ ...view, firstSkip: 'jobs:batch' }} />
}
const ORDER: Group[] = ['apply', 'apply-with-referral', 'skip', 'questions', 'unread']

/**
 * The Batch summary (PRD 6.5): every job a batch read, sorted Apply, Apply with a referral, Skip, then those waiting on
 * a question or a fit read, each with its verdict, top gap and next step, drawn live. The skip line shows once, by the
 * Skips. Shown after every batch, a stopped one too, with what was not read.
 */
export function BatchCard({ msg, card, a }: { msg: Pick<Message, 'id'>; card: BatchCardData; a: BatchView }) {
  const notRead = card.tried - card.targetIds.length
  const left = card.total - card.tried
  const rows = card.targetIds.map((id) => {
    const t = a.targets.get(id)
    if (!t) return { id, group: null, t: null }
    const v = verdictOf(t, a)
    const fit = a.fits.get(id) ?? null
    const group: Group = v.verdict ?? (v.unknown || fit?.asks?.length ? 'questions' : 'unread')
    const gap = v.failed
      ? undefined
      : fit?.gaps
          .map((g) => t.requirements.find((r) => r.id === g))
          .find((r) => r && !mayNotBeNeeded(r) && !acceptedInstead(r, a.answers, t.id))
    return {
      id,
      group,
      t,
      v,
      gap,
      next: nextStepOf(t, v, fit, { contacts: a.contacts, records: a.records, today: a.today }).text
    }
  })
  const gone = rows.filter((r) => !r.t)
  return (
    <Card
      kind={BATCH_KIND}
      title={batchTitle(card.targetIds.length, card.total)}
      reassure={card.targetIds.length ? BATCH_REASSURE : undefined}
      {...explainOf('batch')}
    >
      {ORDER.map((g) => {
        const these = rows.filter((r) => r.group === g)
        if (!these.length) return null
        return (
          <section key={g} className="chat-fit-part" aria-label={BATCH_GROUPS[g]}>
            <h4>{BATCH_GROUPS[g]}</h4>
            {g === 'skip' && <SkipLine employer={false} first={a.firstSkip === `${msg.id}:batch`} />}
            <Rows label={BATCH_GROUPS[g]}>
              {these.map((r) => {
                const title = titleOf(r.t!)
                return (
                  <Row
                    key={r.id}
                    label={title}
                    trailing={
                      <Button size="sm" aria-label={openJobIn(title)} onClick={() => a.onTalk(r.id)}>
                        {OPEN}
                      </Button>
                    }
                  >
                    {r.v?.failed ? (
                      <span className="chat-batch-line">{dealBreakerReason(r.v.failed)}</span>
                    ) : (
                      r.gap && (
                        <span className="chat-batch-line">
                          <strong>{TOP_GAP}</strong> {r.gap.text}
                        </span>
                      )
                    )}
                    <span className="chat-batch-line">
                      <strong>{NEXT_LEAD}</strong> {r.next}
                    </span>
                  </Row>
                )
              })}
            </Rows>
          </section>
        )
      })}
      {gone.length > 0 && <p className="chat-meta">{jobsGone(gone.length)}</p>}
      {notRead > 0 && <p className="chat-meta">{batchNotRead(notRead)}</p>}
      {card.stopped && left > 0 && <p className="chat-meta">{batchLeft(left)}</p>}
    </Card>
  )
}

/**
 * A batch that stopped partway when its tab closed (docs/specs/chat.md, "Continue"), drawn live from its run: how many
 * are done, with Continue (or Start again, for a run of an older version) and Leave it. Once going or ended, it says so.
 */
export function RunCard({ runId, a }: { runId: Id; a: MessageActions }) {
  const run = a.runs.get(runId)
  if (!run) return null
  const open = run.status === 'paused' || run.status === 'waiting'
  const outdated = run.version !== READ_JOBS.version
  // Counted in jobs read, not steps.
  const { done, total } = jobsOf(run)
  const line =
    run.status === 'done'
      ? runFinished(done, total)
      : run.status === 'stopped' || run.status === 'failed'
        ? runLeft(done, total)
        : run.status === 'waiting'
          ? RUN_WAITING
          : open
            ? runPaused(done, total)
            : runGoing(done, total)
  return (
    <Card
      kind={RUN_KIND}
      actions={
        open ? (
          <>
            <Button
              variant="primary"
              aria-disabled={a.busy || undefined}
              onClick={() => !a.busy && a.onContinueRun(runId)}
            >
              {outdated ? START_AGAIN : CONTINUE}
            </Button>
            <Button aria-disabled={a.busy || undefined} onClick={() => !a.busy && a.onLeaveRun(runId)}>
              {LEAVE_IT}
            </Button>
          </>
        ) : undefined
      }
    >
      <p>{line}</p>
      {open && outdated && <p className="chat-meta">{RUN_OUTDATED}</p>}
    </Card>
  )
}
