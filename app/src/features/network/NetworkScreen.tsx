import { useEffect, useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { useStore } from 'zustand'
import { spellingsOf } from '../../domain/contacts'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { MAX_CONTACTS } from '../../runtime/limits'
import { localDay } from '../../domain/days'
import { NETWORK_IMPORT_HASH, coachChatHash, contactHash, navigate } from '../../router'
import { Banner, Button, Empty, PageHeader, Segmented, StatusLine, useLayout } from '../../ui'
import { TRY_AGAIN } from '../messages'
import { SaveError } from '../SaveError'
import { ContactForm } from './ContactForm'
import { useEvent } from './EventForm'
import { EventsView } from './EventsView'
import {
  ADD_CONTACT,
  AT_LIMIT,
  IMPORT_LINKEDIN,
  NETWORK,
  NETWORK_FAILED,
  NETWORK_LEDE,
  NO_ONE,
  NO_ONE_BODY,
  OR,
  READING,
  SHOW,
  TELL_COACH,
  TELL_COACH_AFTER,
  VIEW_WORDS
} from './copy'
import { useLog } from './LogForm'
import type { View } from './network'
import { networkStoreFor, type NetworkState } from './networkStore'
import { ThisWeek } from './ThisWeek'
import { AllView, CompanyView, DueView, WarmView } from './Views'
import './network.css'

// Events is the fifth view (#527, design question 5).
const VIEWS: View[] = ['due', 'warm', 'company', 'all', 'events']
// The view picked last, so coming back from a contact's page shows the same one.
let lastView: View = 'due'
/** @internal test seam: the next page opens on Due this week again. */
export const resetView = () => {
  lastView = 'due'
}

/** Reading, or what to do when the contacts can't be read. */
export function Reading({ s }: { s: NetworkState }) {
  if (s.loadError)
    return (
      <Banner tone="error">
        {NETWORK_FAILED}
        <div className="ui-actions net-retry">
          <Button onClick={() => void s.load()}>{TRY_AGAIN}</Button>
        </div>
      </Banner>
    )
  return <StatusLine>{READING}</StatusLine>
}

/**
 * Add a contact, opening the form; off at the most CareerOS keeps, saying why. Saving opens the new contact's page.
 */
function useAdd(s: NetworkState) {
  const [open, setOpen] = useState(false)
  const full = s.contacts.length >= MAX_CONTACTS
  const button = (size?: 'lg') => (
    <>
      <Button
        variant="primary"
        size={size}
        disabled={full}
        aria-describedby={full ? 'net-full' : undefined}
        onClick={() => setOpen(true)}
      >
        <Plus size={16} aria-hidden />
        {ADD_CONTACT}
      </Button>
      <a className={`btn${size ? ` ${size}` : ''}`} href={NETWORK_IMPORT_HASH}>
        <Upload size={16} aria-hidden />
        {IMPORT_LINKEDIN}
      </a>
      {full && (
        <span className="hint" id="net-full">
          {AT_LIMIT}
        </span>
      )}
    </>
  )
  return { open, setOpen, button }
}

/**
 * The Network tab (PRD v2.5 7.3, 7.4, docs/design/2.5/network.html): the people the person added, in four views, and
 * their events in a fifth. With no one yet, no views: ways to start instead.
 */
export function NetworkScreen({
  repo,
  rt,
  today: clock = () => new Date()
}: {
  repo: Repo
  /** Claude orders This week's steps through it (#526); without it they stay in code's order. */
  rt?: Runtime
  today?: () => Date
}) {
  const store = networkStoreFor(repo)
  const s = useStore(store)
  const today = clock()
  const narrow = useLayout() === 'narrow'
  const [view, setView] = useState<View>(lastView)
  const add = useAdd(s)
  const log = useLog(s, localDay(today))
  const event = useEvent(s)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (v: View) => {
    lastView = v
    setView(v)
  }
  const some = s.loaded && s.contacts.length > 0
  const form = add.open && (
    <ContactForm
      targets={s.targets}
      spellings={spellingsOf(s.records)}
      busy={s.busy}
      onClose={() => add.setOpen(false)}
      onSave={async (f) => {
        const r = await s.save(f)
        if (!r) return null
        if ('problem' in r) return r.problem
        add.setOpen(false)
        navigate(contactHash(r.id))
        return null
      }}
    />
  )
  return (
    <main className="page network">
      <PageHeader title={NETWORK} lede={NETWORK_LEDE} actions={some ? add.button() : undefined} />
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {!s.loaded ? (
        <Reading s={s} />
      ) : !some ? (
        <>
          <Empty title={NO_ONE} action={<div className="ui-actions net-empty-actions">{add.button('lg')}</div>}>
            {NO_ONE_BODY}
          </Empty>
          <p className="net-sub">
            {OR} <a href={coachChatHash('networking')}>{TELL_COACH}</a> {TELL_COACH_AFTER}
          </p>
        </>
      ) : (
        <>
          <div className="net-views">
            <Segmented
              label={SHOW}
              options={VIEWS.map((id) => ({ id, label: VIEW_WORDS[id] }))}
              value={view}
              onChange={pick}
            />
          </div>
          {/* The Networking coach's This week list leads Due this week (#526). */}
          {view === 'due' && <ThisWeek s={s} rt={rt} today={localDay(today)} onLog={log.open} />}
          {view === 'due' && <DueView s={s} today={today} narrow={narrow} onLog={log.open} />}
          {view === 'warm' && <WarmView s={s} today={today} narrow={narrow} />}
          {view === 'company' && <CompanyView s={s} today={today} />}
          {view === 'all' && <AllView s={s} today={today} narrow={narrow} />}
          {view === 'events' && <EventsView s={s} today={today} narrow={narrow} onOpen={event.open} />}
        </>
      )}
      {form}
      {log.drawer}
      {event.drawer}
    </main>
  )
}
