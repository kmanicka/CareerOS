import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { contactNameAt, spellingsOf } from '../../domain/contacts'
import { jobVerdict, type JobVerdict } from '../../domain/dealBreakers'
import { localDay } from '../../domain/days'
import { nextActions } from '../../domain/nextActions'
import { nextStep } from '../../domain/nextStep'
import { shortlist } from '../../domain/shortlist'
import type { Id, Target, Verdict } from '../../model/types'
import { Button, Empty, PageHeader, Segmented, focusSoon } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { AddTarget } from './AddTarget'
import { TargetRow } from './TargetRow'
import { JobsTable, Suggestions } from './JobsTable'
import { nextStepWords } from '../messages'
import { PasteMany } from './PasteMany'
import { Shortlist } from './Shortlist'
import { BatchSummary } from '../chat'
import { jobChatHash, navigate } from '../../router'
import {
  ADD_A_JOB,
  ADD_JOB,
  ALSO_IN_CHAT,
  CLOSE,
  FILTER,
  FILTER_ALL,
  FILTER_LABELS,
  INTRO,
  JOBS,
  NONE_HERE,
  NONE_HERE_HINT,
  NO_JOBS,
  NO_JOBS_HINT,
  TIER_HEADINGS,
  filterCount,
  jobsSummary,
  PASTE_MANY,
  DETAILS_HEAD
} from './copy'
import { createTargetsStore } from './targetsStore'
import './targets.css'
import { SaveError } from '../SaveError'

/** Which jobs the page shows, by verdict, for this visit only. "none" is a job with no verdict yet. */
type Filter = 'all' | Verdict | 'none'
const KINDS = ['apply', 'apply-with-referral', 'skip', 'none'] as const
const kindOf = (v: JobVerdict) => v.verdict ?? 'none'

export function TargetsScreen({ repo, rt, today = () => new Date() }: { repo: Repo; rt: Runtime; today?: () => Date }) {
  const [store] = useState(() => createTargetsStore(repo, rt))
  const s = useStore(store)
  const browser = useBrowser(rt)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // The list comes first. The add form opens from "Add job", and is open from the start when there are no jobs yet.
  const [adding, setAdding] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const page = useRef<HTMLElement>(null)
  const open = adding || (s.loaded && s.targets.length === 0)
  // The form closes once a job is added: focus goes to the new job, else back to "Add job".
  const added = async (read: Promise<boolean>) => {
    const before = new Set(s.targets.map((t) => t.id))
    const ok = await read
    if (ok) {
      setAdding(false)
      const id = store.getState().targets.find((t) => !before.has(t.id))?.id
      focusSoon(
        () =>
          Array.from(page.current?.querySelectorAll<HTMLElement>('[data-item]') ?? [])
            .find((el) => el.getAttribute('data-item') === id)
            ?.querySelector<HTMLElement>('.entry-title'),
        () => opener.current
      )
    }
    return ok
  }

  const [filter, setFilter] = useState<Filter>('all')
  const now = today()
  // One verdict for each job, as on every screen: deal-breakers first, then the latest fit read.
  const verdicts = new Map<Id, JobVerdict>(
    s.targets.map((t) => [t.id, jobVerdict(t, s.fits.get(t.id), s.records, s.answers, s.direction, now)])
  )
  const verdictOf = (id: Id) => verdicts.get(id)!
  // The names the person saved for one company, so a contact at "IBM" is the way in to a job at its other name.
  const spellings = spellingsOf(s.records)
  const count = (k: Filter) => s.targets.filter((t) => kindOf(verdictOf(t.id)) === k).length
  const stillToApply = s.targets.filter((t) => t.status === 'To apply')
  const toApply = stillToApply.filter((t) =>
    ['apply', 'apply-with-referral'].includes(verdictOf(t.id).verdict ?? '')
  ).length
  const toSkip = stillToApply.filter((t) => verdictOf(t.id).verdict === 'skip').length
  const shown = s.targets.filter((t) => filter === 'all' || kindOf(verdictOf(t.id)) === filter)
  const day = localDay(now)
  const stepOf = (t: Target) =>
    nextStepWords(
      nextStep({
        target: t,
        fit: s.fits.get(t.id),
        verdict: verdictOf(t.id),
        contacts: s.contacts,
        records: s.records,
        today: day
      }),
      t
    )
  // This week's shortlist (#303): the jobs still to apply for, in groups with no score.
  const list = shortlist({ targets: s.targets, fits: s.fits, verdictOf: (t) => verdictOf(t.id) })
  // Today's first items, as a start above the table (PRD 6.1).
  const suggestions = nextActions({
    targets: s.targets,
    records: s.records,
    resumes: s.resumes,
    today: day,
    fits: [...s.fits.values()],
    verdicts,
    contacts: s.contacts
  })
  return (
    <main ref={page} className="page targets">
      <PageHeader
        title={JOBS}
        lede={s.targets.length ? jobsSummary(s.targets.length, toApply, toSkip) : INTRO}
        actions={
          !open && (
            <Button ref={opener} variant="primary" aria-expanded={false} onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden /> {ADD_JOB}
            </Button>
          )
        }
      />
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}

      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {open && (
        <section className="add-job" aria-label={ADD_A_JOB}>
          <AddTarget
            busy={s.busy}
            reading={s.reading}
            notice={s.notice}
            pending={s.pending}
            browser={browser}
            onLink={(u) => added(s.addLink(u))}
            onText={(t) => added(s.addText(t))}
            onDetails={(c, r) => added(s.saveDetails(c, r))}
            onCancelDetails={s.cancelDetails}
          />
          <p className="hint">{ALSO_IN_CHAT}</p>
          {adding && s.targets.length > 0 && (
            <div className="row-start">
              <Button
                variant="ghost"
                onClick={() => {
                  setAdding(false)
                  s.cancelDetails()
                }}
              >
                {CLOSE}
              </Button>
            </div>
          )}
        </section>
      )}

      {s.loaded && s.targets.length === 0 && <Empty title={NO_JOBS}>{NO_JOBS_HINT}</Empty>}
      {s.targets.length > 0 && <Shortlist list={list} stepOf={stepOf} />}
      {s.targets.length > 0 && (
        <Segmented<Filter>
          label={FILTER}
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: FILTER_ALL },
            ...KINDS.map((k) => ({ id: k, label: filterCount(FILTER_LABELS[k], count(k)) }))
          ]}
        />
      )}
      {s.targets.length > 0 && shown.length === 0 && <Empty title={NONE_HERE}>{NONE_HERE_HINT}</Empty>}
      {s.targets.length > 0 && <Suggestions actions={suggestions} />}
      {shown.length > 0 && (
        <JobsTable
          targets={shown}
          verdictOf={verdictOf}
          fits={s.fits}
          records={s.records}
          contacts={s.contacts}
          today={now}
        />
      )}
      {s.targets.length > 0 && (
        <section className="paste-many-section" aria-label={PASTE_MANY}>
          <PasteMany
            busy={s.busy || s.reading}
            running={s.many.running}
            step={s.many.step}
            onRead={(urls) => s.readMany(urls)}
            onStop={() => s.stopMany()}
          />
          {s.many.summary && (
            <BatchSummary
              card={s.many.summary}
              view={{
                targets: new Map(s.targets.map((t) => [t.id, t])),
                fits: s.fits,
                records: s.records,
                answers: s.answers,
                direction: s.direction,
                today: now,
                contacts: s.contacts,
                onTalk: (id) => navigate(jobChatHash(id))
              }}
            />
          )}
        </section>
      )}
      {shown.length > 0 && <h2 className="jobs-details-head">{DETAILS_HEAD}</h2>}
      {([1, 2, 3, 4] as const).map((tier) => {
        const rows = shown.filter((t) => t.tier === tier)
        return (
          rows.length > 0 && (
            <section className="tier-section" key={tier} aria-label={TIER_HEADINGS[tier]}>
              <div className="section-head">
                <h2>{TIER_HEADINGS[tier]}</h2>
              </div>
              <ul className="job-list">
                {rows.map((t) => (
                  <TargetRow
                    key={t.id}
                    target={t}
                    verdict={verdictOf(t.id)}
                    step={stepOf(t)}
                    contact={contactNameAt(t, s.contacts, spellings)}
                    today={now}
                    saving={s.savingId === t.id}
                    onEdit={(edit) => void s.edit(t.id, edit)}
                    onRemove={() => void s.remove(t.id)}
                    onOpen={(u) => rt.openExternal(u)}
                  />
                ))}
              </ul>
            </section>
          )
        )
      })}
    </main>
  )
}
