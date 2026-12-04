import { useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, Lock, MoreVertical } from 'lucide-react'
import { useStore } from 'zustand'
import { jobForContact, spellingsOf } from '../../domain/contacts'
import { localDay } from '../../domain/days'
import type { Repo } from '../../model/repo'
import { NETWORK_HASH, contactHash, jobReferralHash, navigate } from '../../router'
import { Button, Card, Menu, MenuItem, PageHeader, Tag, useToast } from '../../ui'
import { NEVER_TO_CLAUDE, PRIVATE_NOTE } from '../messages'
import { SaveError } from '../SaveError'
import { ContactForm } from './ContactForm'
import {
  CONTACT_GONE,
  CONTACT_GONE_BODY,
  DRAFT_A_NOTE,
  EDIT,
  HOW,
  LAST_CONTACT,
  NETWORK,
  NEXT_STEP,
  NOT_SET,
  RELATIONSHIP,
  RELATIONSHIP_WORDS,
  REMOVE_CONTACT,
  TAGS,
  UNDO,
  WARMTH,
  aboutOf,
  claudeSees,
  contactRemoved,
  draftNoteLabel,
  jobsAtTitle,
  longDay,
  moreFor,
  noJobForNote,
  noJobsAt,
  roleAt,
  stepByLong
} from './copy'
import { jobsFor } from './network'
import { networkStoreFor } from './networkStore'
import { Reading } from './NetworkScreen'
import { JobLine, WarmthTag } from './Views'
import './network.css'

const Back = () => (
  <a className="net-back" href={NETWORK_HASH}>
    <ChevronLeft size={16} aria-hidden />
    {NETWORK}
  </a>
)

/** One row of About: what it is, and the person's answer or Not set. */
const Fact = ({ k, children }: { k: string; children: ReactNode }) => (
  <div>
    <dt>{k}</dt>
    <dd>{children}</dd>
  </div>
)

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/**
 * A contact's page (PRD v2.5 7.1, docs/design/2.5/network.html state 5): who they are and how the person knows them,
 * relationship and warmth, last contact, the next step, tags, the private note (marked, never sent to Claude) and the
 * saved jobs at their company. Draft a note and Edit; Remove is in the menu, with Undo. The interactions log and Log
 * an interaction come with #525.
 */
export function ContactScreen({
  repo,
  id,
  today: clock = () => new Date()
}: {
  repo: Repo
  id: string
  today?: () => Date
}) {
  const store = networkStoreFor(repo)
  const s = useStore(store)
  const today = clock()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const c = s.contacts.find((x) => x.id === id)
  if (!s.loaded || !c)
    return (
      <main className="page network">
        <Back />
        {s.loaded ? <PageHeader title={CONTACT_GONE} lede={CONTACT_GONE_BODY} /> : <Reading s={s} />}
      </main>
    )
  const day = localDay(today)
  const first = firstName(c.name)
  const spellings = spellingsOf(s.records)
  const job = jobForContact(c, s.targets, spellings)
  const jobs = jobsFor(c, s.targets, spellings)
  const remove = async () => {
    const gone = await s.remove(c.id)
    if (!gone) return
    navigate(NETWORK_HASH)
    toast.show(contactRemoved(gone.contact.name), {
      label: UNDO,
      run: () => void s.putBack(gone),
      focus: () => document.querySelector<HTMLElement>(`#content a[href="${contactHash(gone.contact.id)}"]`)
    })
  }
  return (
    <main className="page network">
      <Back />
      <PageHeader
        title={c.name}
        lede={roleAt(c.role, c.company)}
        actions={
          <>
            {/* Log an interaction leads here once the log comes (#525). */}
            {job ? (
              <a
                className="btn"
                href={jobReferralHash(job.id)}
                aria-label={draftNoteLabel(c.name, job.role, job.company)}
              >
                {DRAFT_A_NOTE}
              </a>
            ) : (
              <Button disabled aria-describedby="net-no-job">
                {DRAFT_A_NOTE}
              </Button>
            )}
            <Button onClick={() => setEditing(true)}>{EDIT}</Button>
            <Menu name={moreFor(c.name)} label={<MoreVertical size={20} aria-hidden />}>
              <MenuItem danger onSelect={() => void remove()}>
                {REMOVE_CONTACT}
              </MenuItem>
            </Menu>
          </>
        }
      />
      {!job && (
        <p className="hint" id="net-no-job">
          {noJobForNote(c.company, first)}
        </p>
      )}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <Card title={aboutOf(first)} titleAs="h2">
        <dl className="net-facts">
          <Fact k={HOW}>{c.how || NOT_SET}</Fact>
          <Fact k={RELATIONSHIP}>{c.relationship ? RELATIONSHIP_WORDS[c.relationship] : NOT_SET}</Fact>
          <Fact k={WARMTH}>{c.warmth ? <WarmthTag c={c} /> : NOT_SET}</Fact>
          <Fact k={LAST_CONTACT}>{c.lastContact ? longDay(c.lastContact, day) : NOT_SET}</Fact>
          <Fact k={NEXT_STEP}>{c.nextStep ? stepByLong(c.nextStep.text, c.nextStep.due, day) : NOT_SET}</Fact>
          <Fact k={TAGS}>
            {c.tags?.length ? (
              <span className="net-tags">
                {c.tags.map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </span>
            ) : (
              NOT_SET
            )}
          </Fact>
        </dl>
        {c.note && (
          <div className="net-private" role="group" aria-labelledby="net-private-head">
            <div className="net-private-head" id="net-private-head">
              <Lock size={16} aria-hidden />
              {PRIVATE_NOTE}
            </div>
            <p className="net-private-line">{NEVER_TO_CLAUDE}</p>
            <p className="net-private-text">{c.note}</p>
          </div>
        )}
      </Card>
      <Card title={jobsAtTitle(c.company)} titleAs="h2">
        {jobs.length ? (
          <ul className="net-plain">
            {jobs.map((t) => (
              <JobLine key={t.id} t={t} s={s} today={today} />
            ))}
          </ul>
        ) : (
          <p className="net-sub">{noJobsAt(c.company)}</p>
        )}
      </Card>
      <p className="ui-msg-source">{claudeSees(first)}</p>
      {editing && (
        <ContactForm
          contact={c}
          targets={s.targets}
          spellings={spellings}
          busy={s.busy}
          onClose={() => setEditing(false)}
          onSave={async (f) => {
            const r = await s.save(f, c.id)
            if (r && 'problem' in r) return r.problem
            if (r) setEditing(false)
            return null
          }}
        />
      )}
    </main>
  )
}
