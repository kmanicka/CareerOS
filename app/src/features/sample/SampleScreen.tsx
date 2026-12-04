import { useMemo, useState } from 'react'
import { entryLines } from '../../export/resumeModel'
import { KIND_LABEL, labelOf } from '../../domain/labels'
import type { DealBreaker } from '../../domain/dealBreakers'
import type { FitResult, Rec } from '../../model/types'
import { navigate } from '../../router'
import { Banner, Button, Card, Row, Rows, Segmented, Tag, Verdict } from '../../ui'
import {
  CHECK_NAMES,
  LEFT_REASONS,
  MET,
  NOT_ANSWERED,
  NOT_MET,
  RESULT_LABELS,
  SPONSOR_SAYS,
  VERDICT_WORDS,
  dealBreakerNote,
  dealBreakerReason
} from '../messages'
import { buildOthers, buildSample, type SampleJob } from './sample'
import {
  DEAL_BREAKERS,
  DEAL_BREAKERS_FIRST,
  HOW_MADE,
  LEFT_OUT,
  LEFT_OUT_INTRO,
  LEFT_TAG,
  ORIGINAL_FACT,
  PROFILE_INTRO,
  FIT_KIND,
  jobTitle,
  LIKE_ME,
  PEOPLE,
  profileOf,
  RESUME_INTRO,
  SAMPLE_LABEL,
  START_OWN,
  TAILORED_RESUME,
  VERDICT,
  WHAT_JOB_ASKS
} from './copy'
import './sample.css'

const resultTone = (r: FitResult) => (r === 'met' ? 'new' : 'neutral')

function Resume({ resume, records }: { resume: NonNullable<SampleJob['resume']>; records: Rec[] }) {
  const { page, left } = resume
  const byId = new Map(records.map((r) => [r.id, r]))
  return (
    <>
      <section className="stack-tight" aria-label={TAILORED_RESUME}>
        <h3>{TAILORED_RESUME}</h3>
        <p className="hint">{RESUME_INTRO}</p>
        <div className="sample-doc">
          <p className="sample-name">{page.name}</p>
          {page.contact && <p className="sample-contact">{page.contact}</p>}
          {page.sections.map((sec) => (
            <section key={sec.section} aria-label={sec.title} className="stack-tight">
              <h4>{sec.title}</h4>
              {sec.groups.map((g, i) => (
                <div key={g.positionId ?? i} className="stack-tight">
                  {g.entry && <p className="sample-entry">{entryLines(g.entry).join(' · ')}</p>}
                  {g.lines.length > 0 && (
                    <ul className="plain-list sample-lines">
                      {g.lines.map((l) => (
                        <li key={l.line.id}>{l.line.text}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          ))}
        </div>
      </section>
      {left.length > 0 && (
        <section className="stack-tight sample-left" aria-label={LEFT_OUT}>
          <h3>{LEFT_OUT}</h3>
          <p className="hint">{LEFT_OUT_INTRO}</p>
          <ul className="plain-list">
            {left.map((l, i) => (
              <li key={i} className="stack-tight">
                <span>
                  <Tag tone="del">{LEFT_TAG}</Tag> <del>{l.text}</del>
                </span>
                <span className="sample-why">{LEFT_REASONS[l.reason](l.term)}</span>
                {l.restsOn.map((id) => {
                  const r = byId.get(id)
                  return r ? (
                    <span key={id} className="hint">
                      {ORIGINAL_FACT}: {labelOf(r)}
                    </span>
                  ) : null
                })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** One deal-breaker, settled by code (`jobVerdict`): what the posting says about sponsorship, or Met or Not met. */
function DealBreakerRow({ d, note }: { d: DealBreaker; note?: string }) {
  const trailing =
    d.check === 'sponsor' ? (
      <Tag tone={d.says === 'sponsors' ? 'new' : 'neutral'}>{SPONSOR_SAYS[d.says]}</Tag>
    ) : d.state === 'unknown' ? (
      <Tag>{NOT_ANSWERED}</Tag>
    ) : (
      <Tag tone={d.state === 'met' ? 'new' : 'neutral'}>{d.state === 'met' ? MET : NOT_MET}</Tag>
    )
  const sub = note ?? (d.check === 'sponsor' ? (d.quote ? `“${d.quote}”` : dealBreakerNote(d)) : d.asked)
  return (
    <Row label={CHECK_NAMES[d.check]} trailing={trailing}>
      {sub}
    </Row>
  )
}

function Job({ job, records }: { job: SampleJob; records: Rec[] }) {
  const { target, fit, verdict: v } = job
  const title = jobTitle(target.role, target.company)
  const verdict = v.verdict ?? fit.verdict
  // Must-haves shown as deal-breakers are not asked again, and standard wording such as "excellent communication
  // skills" is never counted, so it is not shown either.
  const above = new Set(
    v.dealBreakers.flatMap((d) => ('requirementId' in d && d.requirementId ? [d.requirementId] : []))
  )
  const reqs = target.requirements.filter((r) => r.tier !== 'boilerplate' && !above.has(r.id))
  return (
    <section className="sample-job stack" aria-label={title}>
      <Card kind={FIT_KIND} title={title} titleAs="h2">
        {target.location && <p className="hint">{target.location}</p>}
        {v.dealBreakers.length > 0 && (
          <>
            <h3>{DEAL_BREAKERS_FIRST}</h3>
            <Rows label={DEAL_BREAKERS}>
              {v.dealBreakers.map((d) => (
                <DealBreakerRow key={d.check} d={d} note={job.notes?.[d.check]} />
              ))}
            </Rows>
          </>
        )}
        <section className="stack-tight" aria-label={VERDICT}>
          <p>
            <Verdict tone={verdict === 'skip' ? 'neutral' : 'positive'}>{VERDICT_WORDS[verdict]}</Verdict>
          </p>
          <p className="sample-reason">{v.failed ? dealBreakerReason(v.failed) : fit.reason}</p>
        </section>
        {reqs.length > 0 && (
          <>
            <h3>{WHAT_JOB_ASKS}</h3>
            <Rows label={WHAT_JOB_ASKS}>
              {reqs.map((r) => {
                const it = fit.items.find((i) => i.requirementId === r.id)
                return (
                  <Row
                    key={r.id}
                    label={r.text}
                    trailing={it && <Tag tone={resultTone(it.result)}>{RESULT_LABELS[it.result]}</Tag>}
                  >
                    {it?.note}
                  </Row>
                )
              })}
            </Rows>
          </>
        )}
      </Card>
      {job.resume && <Resume resume={job.resume} records={records} />}
    </section>
  )
}

type Who = keyof typeof PEOPLE

/**
 * Made-up people and made-up jobs, for someone who wants to see what CareerOS does before adding anything: a laid-off
 * backend engineer (first), a product manager with a tailored resume, and a new grad on OPT. It reads nothing from the
 * store and writes nothing to it, and it never calls Claude.
 */
export function SampleScreen() {
  const pm = useMemo(() => buildSample(), [])
  const others = useMemo(() => buildOthers(), [])
  const [who, setWho] = useState<Who>('eng')
  const sample = who === 'pm' ? pm : others.find((o) => o.id === who)!
  const leave = (
    <Button variant="primary" onClick={() => navigate('#/start')}>
      {START_OWN}
    </Button>
  )
  return (
    <main className="page sample">
      <p>
        <Tag>{SAMPLE_LABEL}</Tag>
      </p>
      <h1>{PEOPLE[who].title}</h1>
      <div className="stack">
        <Segmented<Who>
          label={LIKE_ME}
          value={who}
          onChange={setWho}
          options={(Object.keys(PEOPLE) as Who[]).map((id) => ({ id, label: PEOPLE[id].label }))}
        />
        <Banner>{PEOPLE[who].note}</Banner>
        <p className="lede">{PEOPLE[who].intro}</p>
        <p className="hint">{HOW_MADE}</p>
        <div className="row-start">{leave}</div>
        {sample.jobs.map((j) => (
          <Job key={j.target.id} job={j} records={sample.records} />
        ))}
        <section className="stack-tight sample-job" aria-label={profileOf(PEOPLE[who].name)}>
          <Card title={profileOf(PEOPLE[who].name)} titleAs="h2">
            <p className="hint">{PROFILE_INTRO}</p>
            <Rows label={profileOf(PEOPLE[who].name)}>
              {sample.records.map((r) => (
                <Row key={r.id} label={labelOf(r)} trailing={<Tag>{KIND_LABEL[r.kind]}</Tag>} />
              ))}
            </Rows>
          </Card>
        </section>
        <div className="row-start">{leave}</div>
      </div>
    </main>
  )
}
