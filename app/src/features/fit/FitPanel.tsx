import { useState } from 'react'
import type { EligibilityAnswer, FitRead, FitResult, GateAnswer, Rec, Requirement, Target } from '../../model/types'
import { countYears, type JobVerdict } from '../../domain/dealBreakers'
import {
  acceptedInstead,
  answerFor,
  answerKey,
  isCredentialAsk,
  isSoftAsk,
  mayNotBeNeeded,
  rolesPicked,
  standingOf,
  takesAdjustments
} from '../../domain/eligibility'
import { Button, Tag } from '../../ui'
import { KIND_LABEL, labelOf } from '../../domain/labels'
import { relatedFact } from '../../domain/related'
import {
  READING,
  CHOICES,
  MET,
  NOT_MET,
  STATUS_NOT_SET,
  EMPLOYER_SKIP,
  RESULT_LABELS,
  REVIEW_TONE,
  employerCaused,
  REVIEW_WORDS,
  SKIP_LINE,
  VERDICT_WORDS,
  DEGREE_ACCEPTED,
  dealBreakerReason,
  yearsFromPicked
} from '../messages'
import { groupRequirements } from './fit'
import {
  ANSWER_KEPT,
  IN_YOUR_WORDS,
  inYourWordsFor,
  ANSWER_WORDS,
  CAN_YOU_MEET,
  CHANGE_ANSWER,
  HIDE_SUPPORTS,
  answerLabel,
  changeAnswerLabel,
  PROFILE_CHANGED,
  READ_AGAIN,
  SHOW_SUPPORTS,
  STANDARD_WORDING,
  VERDICT,
  WORK_ON_THESE,
  claudesRead,
  readOn,
  recordsBehind,
  whatSupports,
  MAY_NOT_NEED_TAG,
  ROLE_GAP
} from './copy'

type Item = FitRead['items'][number]

/** A met requirement reads as good news; the rest stay neutral, and their words say how close they are. */
const resultTone = (r: FitResult) => (r === 'met' ? 'new' : 'neutral')

/** The fact to describe in new words for a requirement (domain/related.ts). */
const bridgeTo = (item: Item, records: Rec[]): string | undefined => relatedFact(item.recordIds, records)?.id
/** Profile with "Describe in your own words" open on that fact (see router.ts). */
const bridgeHref = (id: string, req: string) =>
  `#/profile?bridge=${encodeURIComponent(id)}&for=${encodeURIComponent(req)}`

function Supports({ req, item, records }: { req: Requirement; item: Item; records: Rec[] }) {
  const [open, setOpen] = useState(false)
  const mine = item.recordIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is Rec => !!r && r.prov.review !== 'rejected')
  if (mine.length === 0) return null
  return (
    <div className="stack-tight">
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-label={whatSupports(req.text, open)}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? HIDE_SUPPORTS : SHOW_SUPPORTS}
      </Button>
      {open && (
        <ul className="plain-list" aria-label={recordsBehind(req.text)}>
          {mine.map((r) => (
            <li key={r.id} className="fit-support">
              <span>
                {KIND_LABEL[r.kind]}: {labelOf(r)}
              </span>{' '}
              <Tag tone={REVIEW_TONE[r.prov.review]}>{REVIEW_WORDS[r.prov.review]}</Tag>
              {r.prov.quote && <blockquote className="fit-quote">{r.prov.quote}</blockquote>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The question a must-have the profile cannot show asks: Yes, Yes with adjustments (this job only), or No. */
function Ask({ req, busy, onAnswer }: { req: Requirement; busy: boolean; onAnswer: (a: GateAnswer) => void }) {
  const choices: GateAnswer[] = takesAdjustments(req.text) ? CHOICES : ['yes', 'no']
  return (
    <div className="fit-ask stack-tight" role="group" aria-label={`${CAN_YOU_MEET} ${req.text}`}>
      <span>{CAN_YOU_MEET}</span>
      <div className="row-start">
        {choices.map((c) => (
          <Button
            key={c}
            variant={c === 'yes' ? 'primary' : undefined}
            disabled={busy}
            aria-label={answerLabel(ANSWER_WORDS[c], req.text)}
            onClick={() => onAnswer(c)}
          >
            {ANSWER_WORDS[c]}
          </Button>
        ))}
      </div>
      <span className="hint">{ANSWER_KEPT}</span>
    </div>
  )
}

function Line({
  req,
  item,
  records,
  asked,
  answered,
  busy,
  onAnswer,
  onForget
}: {
  req: Requirement
  item: Item | undefined
  records: Rec[]
  asked: boolean
  answered: EligibilityAnswer | undefined
  busy: boolean
  onAnswer: (a: GateAnswer) => void
  onForget: () => void
}) {
  return (
    <li className="fit-line">
      <div className="fit-line-head">
        <span>{req.text}</span>
        {mayNotBeNeeded(req) ? (
          <Tag>{MAY_NOT_NEED_TAG}</Tag>
        ) : item && isCredentialAsk(req) ? (
          // A licence or clearance is held or not: Met or Not met, read against the credential's status.
          <Tag tone={resultTone(item.result)}>{item.result === 'met' ? MET : NOT_MET}</Tag>
        ) : (
          item && <Tag tone={resultTone(item.result)}>{RESULT_LABELS[item.result]}</Tag>
        )}
        {item && isCredentialAsk(req) && standingOf(item.recordIds, records)?.state === 'unset' && (
          <Tag tone="outline">{STATUS_NOT_SET}</Tag>
        )}
        {isSoftAsk(req) && item && item.result !== 'met' && <Tag>{ROLE_GAP}</Tag>}
      </div>
      {item?.note && <p className="hint">{item.note}</p>}
      {item && (item.result === 'transferable' || item.result === 'partly') && bridgeTo(item, records) && (
        <a
          className="fit-bridge"
          href={bridgeHref(bridgeTo(item, records) as string, req.text)}
          aria-label={inYourWordsFor(req.text)}
        >
          {IN_YOUR_WORDS}
        </a>
      )}
      {asked && <Ask req={req} busy={busy} onAnswer={onAnswer} />}
      {!asked && answered && (
        <Button variant="ghost" disabled={busy} aria-label={changeAnswerLabel(req.text)} onClick={onForget}>
          {CHANGE_ANSWER}
        </Button>
      )}
      {item && <Supports req={req} item={item} records={records} />}
    </li>
  )
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })

/** The latest fit read: the answer in words, the work to do, and what each requirement rests on. */
export function FitPanel({
  target,
  fit,
  records,
  changed,
  busy,
  reading,
  answers = [],
  v,
  onAgain,
  onAnswer = () => undefined,
  onForget = () => undefined
}: {
  target: Target
  fit: FitRead
  records: Rec[]
  changed: boolean
  busy: boolean
  /** Claude is reading the fit again (not just an answer being saved). */
  reading: boolean
  answers?: EligibilityAnswer[]
  /** The one verdict for the job (`jobVerdict`), as the conversation shows it: deal-breakers first. */
  v: JobVerdict
  onAgain: () => void
  onAnswer?: (requirementId: string, answer: GateAnswer) => void
  onForget?: (key: string) => void
}) {
  const [showStandard, setShowStandard] = useState(false)
  // Years from the roles the person picked are counted to the day the screen opened.
  const [today] = useState(() => new Date())
  const { groups, boilerplate } = groupRequirements(target.requirements)
  // A must-have that is a deal-breaker is asked above, with the deal-breakers, not again on its line.
  const askedAbove = new Set(
    v.dealBreakers.flatMap((d) => ('requirementId' in d && d.requirementId ? [d.requirementId] : []))
  )
  const item = (id: string) => fit.items.find((i) => i.requirementId === id)
  const gaps = fit.gaps
    .map((id) => target.requirements.find((r) => r.id === id))
    .filter((r): r is Requirement => !!r && r.tier !== 'boilerplate' && !mayNotBeNeeded(r))
    // A degree the person said their experience is accepted in place of is never the top gap (PRD 9.7).
    .sort((x, y) => Number(acceptedInstead(x, answers, target.id)) - Number(acceptedInstead(y, answers, target.id)))

  return (
    <div className="stack fit-panel">
      <section className="verdict" aria-label={VERDICT}>
        {v.verdict && <h2 className="verdict-word">{VERDICT_WORDS[v.verdict]}</h2>}
        {v.verdict === 'skip' && !employerCaused(v.failed) && <p className="verdict-skip">{SKIP_LINE}</p>}
        {v.failed && employerCaused(v.failed) ? (
          <p className="verdict-reason">{EMPLOYER_SKIP}</p>
        ) : v.failed ? (
          <p className="verdict-reason">{dealBreakerReason(v.failed)}</p>
        ) : (
          v.verdict && <p className="verdict-reason">{fit.reason}</p>
        )}
        {target.tierSetBy === 'person' && v.verdict && !v.failed && <p className="hint">{claudesRead(fit.reason)}</p>}
        <div className="row-start">
          <span className="hint">{readOn(dateOf(fit.createdAt))}</span>
          <Button disabled={busy} onClick={onAgain}>
            {READ_AGAIN}
          </Button>
        </div>
        {reading && <span className="hint">{READING}</span>}
        {changed && <p className="hint">{PROFILE_CHANGED}</p>}
      </section>

      {gaps.length > 0 && (
        <section aria-label={WORK_ON_THESE} className="stack-tight">
          <h2>{WORK_ON_THESE}</h2>
          <ul className="plain-list">
            {gaps.map((g) => {
              const it = item(g.id)
              const picked = rolesPicked(g, answers, target.id)
              return (
                <li key={g.id}>
                  <span>{g.text}</span> {it && <Tag tone={resultTone(it.result)}>{RESULT_LABELS[it.result]}</Tag>}
                  {it?.note && <p className="hint">{it.note}</p>}
                  {acceptedInstead(g, answers, target.id) && <p className="hint">{DEGREE_ACCEPTED}</p>}
                  {picked && <p className="hint">{yearsFromPicked(countYears(records, today, picked).years)}</p>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.tier} aria-label={g.heading} className="stack-tight">
          <h2>{g.heading}</h2>
          <ul className="plain-list fit-list">
            {g.reqs.map((r) => (
              <Line
                key={r.id}
                req={r}
                item={item(r.id)}
                records={records}
                asked={(fit.asks?.includes(r.id) ?? false) && !askedAbove.has(r.id)}
                answered={
                  r.tier === 'gate' && !askedAbove.has(r.id) && (item(r.id)?.recordIds.length ?? 0) === 0
                    ? answerFor(r, answers, target.id)
                    : undefined
                }
                busy={busy}
                onAnswer={(a) => onAnswer(r.id, a)}
                onForget={() => onForget(answerKey(r))}
              />
            ))}
          </ul>
        </section>
      ))}

      {boilerplate.length > 0 && (
        <section aria-label={STANDARD_WORDING} className="stack-tight">
          <Button variant="ghost" aria-expanded={showStandard} onClick={() => setShowStandard((s) => !s)}>
            {STANDARD_WORDING}
          </Button>
          {showStandard && (
            <ul className="plain-list">
              {boilerplate.map((r) => (
                <li key={r.id}>{r.text}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
