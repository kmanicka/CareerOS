import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Briefcase, CalendarDays, Copy, ExternalLink, FileText, Users } from 'lucide-react'
import { useStore } from 'zustand'
import { localDay } from '../../domain/days'
import { labelOf } from '../../domain/labels'
import { ConflictError, FullError } from '../../model/errors'
import type { Repo } from '../../model/repo'
import type { Id, InboxItem, Rec, SentenceItem } from '../../model/types'
import { NETWORK_HASH, contactHash, pathHash } from '../../router'
import type { Runtime } from '../../runtime/types'
import { Button, Card, Empty, FactChip, LeftOutLine, Select, Sentence, focusSoon, useToast } from '../../ui'
import { useCanvas } from '../canvas'
import { RULE_UNKNOWN, RULE_WORDS, coachOf } from '../chat'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { networkStoreFor, useEvent } from '../network'
import { SaveError } from '../SaveError'
import { TargetError } from '../targets'
import { BriefingCard, MissedNote, useCopy } from './Briefing'
import { openBriefings } from './open'
import {
  ACCEPT_WORDS,
  ADDED_EVENT,
  ADDED_STEP,
  CONFIRMED,
  COPY_PROMPT,
  DISMISS,
  DISMISS_LEFT_OUT,
  DROP_WORDS,
  EXAMPLE_PROMPT,
  FROM_CLAUDE,
  GONE,
  GROUP_WORDS,
  HAD_JOB,
  KEPT,
  KEPT_NOTE,
  LEDE,
  NO_PATH,
  NOTHING_YET,
  NOTHING_YET_BODY,
  OPEN_IT,
  PAGE_SAYS,
  PART_LEFT_OUT,
  PATH_FULL,
  PICK_PATH,
  POSTING_SAYS,
  SAVED_JOB,
  UNCONFIRMED,
  UNDO,
  addedEvent,
  addedResource,
  addedStep,
  addedTo,
  dismissed,
  doneBriefing,
  forPath,
  fromWhere,
  hadJob,
  itemsLeftOut,
  jobTitle,
  named,
  noteFrom,
  openIt,
  postedOn,
  savedJob,
  stepWords
} from './copy'
import {
  addResource,
  addStep,
  briefingsOf,
  dismissDropped,
  dismissItem,
  groupsOf,
  markAccepted,
  missedOf,
  putBack,
  readView,
  saveJob,
  type Item,
  type Kind,
  type View
} from './inbox'
import './inbox.css'

const ICONS: Record<Kind, typeof Briefcase> = {
  job: Briefcase,
  contactStep: Users,
  resource: BookOpen,
  note: FileText,
  event: CalendarDays
}
const TITLE_ID = 'from-claude-title'
const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
/** A coach's name, only for a coach that is here: an unknown id is never shown as another coach. */
const coachName = (id: string | undefined) => {
  const c = id ? coachOf(id) : null
  return c && c.id === id ? c.name : null
}

/** Claude's checked sentences, with a chip for each fact one rests on. A chip opens the fact. */
function Said({ items, byId, onFact }: { items: SentenceItem[]; byId: Map<Id, Rec>; onFact: (id: Id) => void }) {
  return (
    <p className="ib-body">
      {items.map((s, i) => (
        <Sentence
          key={i}
          gutter={null}
          general={s.facts.length === 0}
          facts={
            s.facts.length
              ? s.facts.map((id) => {
                  const r = byId.get(id)
                  if (!r) return null
                  const state = r.prov.review === 'confirmed' ? 'confirmed' : 'unconfirmed'
                  return (
                    <FactChip
                      key={id}
                      state={state}
                      label={short(labelOf(r))}
                      word={UNCONFIRMED}
                      spoken={labelOf(r)}
                      saidState={CONFIRMED}
                      onOpen={() => onFact(id)}
                    />
                  )
                })
              : undefined
          }
        >
          {s.text}
        </Sentence>
      ))}
    </p>
  )
}

function Link({ href }: { href: string }) {
  return (
    <a className="ib-link" href={href} target="_blank" rel="noopener noreferrer">
      {href}
      <ExternalLink size={14} aria-hidden />
    </a>
  )
}

/**
 * From Claude on Today (PRD v2.5 5.3, docs/design/2.5/inbox.html): what Claude left in the inbox from the host chat or
 * a coach's schedule, checked on the way in and grouped by kind. Each item has Accept, which runs the same code as the
 * matching card, and Dismiss, which deletes it with Undo. Hidden when there is nothing to show.
 */
export function FromClaude({
  repo,
  rt,
  today = () => new Date(),
  onChange
}: {
  repo: Repo
  rt: Runtime
  today?: () => Date
  /** Something was saved elsewhere in CareerOS: the page around it may read again. */
  onChange?: () => void
}) {
  const [view, setView] = useState<View | null>(null)
  const copy = useCopy()
  const [busy, setBusy] = useState<Id | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [itemError, setItemError] = useState<{ id: Id; text: string } | null>(null)
  const [picked, setPicked] = useState<Record<Id, string>>({})
  /** Jobs accepted that were in Jobs already, so their line says so. */
  const [had, setHad] = useState<ReadonlySet<Id>>(new Set())
  const toast = useToast()
  const canvas = useCanvas()
  const network = useStore(networkStoreFor(repo))
  const eventItem = useRef<Item<'event'> | null>(null)
  const event = useEvent(network, (eventId) => {
    const it = eventItem.current
    if (it) void accept(it, async () => ({ made: eventId, toast: addedEvent(it.name) }))
  })
  const day = localDay(today())
  const load = async () => {
    try {
      const v = await readView(repo, today())
      setView(v)
      // From Claude's empty state shows only until something has been here (#538).
      if (!v.prefs.inboxUsed && v.inbox.items.length + v.inbox.dropped.length > 0)
        void repo.setPrefs({ inboxUsed: true }).catch(() => undefined)
    } catch {
      // Today says when its own reads fail; From Claude stays out of the way.
      setView(null)
    }
  }
  useEffect(() => {
    void load()
    // A briefing made on open (#539) shows once it is written.
    void openBriefings(repo, rt, today()).then((n) => (n > 0 ? load() : undefined))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const failed = (e: unknown) =>
    e instanceof ConflictError
      ? CHANGED_ELSEWHERE
      : e instanceof FullError
        ? FULL(e.message)
        : e instanceof TargetError
          ? e.message
          : SAVE_FAILED
  /** Changes one item as shown, or takes it away. */
  const show = (id: Id, change: (i: Item) => Item | null) =>
    setView(
      (v) =>
        v && {
          ...v,
          inbox: {
            ...v.inbox,
            items: v.inbox.items.flatMap((i) => (i.id !== id || i.kind === 'briefing' ? [i] : (change(i) ?? [])))
          }
        }
    )

  /** Runs an Accept: the write, then the item marked accepted with what it became, as a line with a toast. */
  async function accept(it: Item, write: () => Promise<{ made?: Id; toast: string; had?: boolean } | string>) {
    setBusy(it.id)
    setItemError(null)
    setError(null)
    try {
      const r = await write()
      if (typeof r === 'string') return setItemError({ id: it.id, text: r })
      const accepted = await markAccepted(repo, it.id, r.made, today())
      if (!accepted) return setItemError({ id: it.id, text: GONE })
      if (r.had) setHad((x) => new Set(x).add(it.id))
      show(it.id, (i) => ({ ...i, accepted }))
      toast.show(r.toast)
      focusSoon(() => document.querySelector<HTMLElement>(`[data-inbox="${it.id}"] .ib-done-line`))
      onChange?.()
      // The contacts, jobs and paths it names may have changed.
      void load()
    } catch (e) {
      setError(failed(e))
    } finally {
      setBusy(null)
    }
  }

  async function dismiss(it: Item, title: string) {
    setBusy(it.id)
    setError(null)
    try {
      const doc = await dismissItem(repo, it.id)
      show(it.id, () => null)
      focusSoon(() => document.getElementById(TITLE_ID)?.closest('h2'))
      if (doc)
        toast.show(dismissed(title), {
          label: UNDO,
          run: () => void undo(doc),
          focus: () => document.querySelector<HTMLElement>(`[data-inbox="${doc.id}"] button`)
        })
    } catch (e) {
      setError(failed(e))
    } finally {
      setBusy(null)
    }
  }
  /** Done with a briefing: marked accepted, so it leaves Today and stays on its coach's page. */
  async function done(id: Id, coach: string | null) {
    setBusy(id)
    setError(null)
    try {
      const accepted = await markAccepted(repo, id, undefined, today())
      setView(
        (v) =>
          v && {
            ...v,
            inbox: { ...v.inbox, items: v.inbox.items.map((i) => (i.id === id && accepted ? { ...i, accepted } : i)) }
          }
      )
      if (coach) toast.show(doneBriefing(coach))
      focusSoon(() => document.querySelector<HTMLElement>('main h1'))
      onChange?.()
    } catch (e) {
      setError(failed(e))
    } finally {
      setBusy(null)
    }
  }
  /** Not now on a missed run: runs missed before now are seen (PRD v2.5 9.4). */
  async function seen() {
    const missedSeen = today().toISOString()
    try {
      await repo.setPrefs({ missedSeen })
      setView((v) => v && { ...v, prefs: { ...v.prefs, missedSeen } })
      focusSoon(() => document.querySelector<HTMLElement>('main h1'))
    } catch (e) {
      setError(failed(e))
    }
  }
  async function clearDropped(ids: Id[]) {
    setError(null)
    try {
      await dismissDropped(repo, ids)
      await load()
      focusSoon(() => document.getElementById(TITLE_ID)?.closest('h2'))
    } catch (e) {
      setError(failed(e))
    }
  }
  async function undo(doc: InboxItem) {
    try {
      await putBack(repo, doc)
      await load()
    } catch (e) {
      setError(failed(e))
    }
  }

  if (!view) return event.drawer || null
  const groups = groupsOf(view, day)
  const dropped = view.inbox.dropped
  const dropIds = dropped.flatMap((d) => (d.id ? [d.id] : []))
  const nameOf = (id: string | undefined) => view.coaches.find((c) => c.id === id)?.name ?? coachName(id)
  // A coach's briefings and the runs that left none (#538) come before the groups, each its own card or note.
  const top = (
    <>
      {missedOf(view, today()).map((m) => (
        <MissedNote key={m.coach.id} m={m} onSeen={() => void seen()} />
      ))}
      {briefingsOf(view)
        .filter((b) => !b.accepted)
        .map((b) => (
          <BriefingCard
            key={b.id}
            b={b}
            view={view}
            coach={nameOf(b.coach)}
            busy={busy !== null}
            onDone={() => void done(b.id, nameOf(b.coach))}
          />
        ))}
    </>
  )
  if (groups.length === 0 && dropped.length === 0)
    return (
      <>
        {top}
        {!view.prefs.inboxUsed && view.inbox.items.length === 0 && (
          <section className="today-section" aria-label={FROM_CLAUDE}>
            <Empty
              title={NOTHING_YET}
              action={
                <Button onClick={() => void copy(EXAMPLE_PROMPT)}>
                  <Copy size={16} aria-hidden />
                  {COPY_PROMPT}
                </Button>
              }
            >
              {NOTHING_YET_BODY}
            </Empty>
          </section>
        )}
        {error && <SaveError message={error} onDismiss={() => setError(null)} />}
        {event.drawer}
      </>
    )

  const byId = new Map(view.records.map((r) => [r.id, r]))
  const contacts = new Map(view.contacts.map((c) => [c.id, c]))
  const targets = new Map(view.targets.map((t) => [t.id, t]))
  const paths = new Map(view.paths.map((p) => [p.id, p]))
  const onFact = (id: Id) => canvas?.open({ kind: 'fact', id })

  const when = (it: Item) => fromWhere(it.via, coachName(it.coach), dayOf(it.at))
  const titleOf = (it: Item): string => {
    switch (it.kind) {
      case 'job':
        return jobTitle(it.role, it.company)
      case 'contactStep': {
        const c = contacts.get(it.contactId)
        const t = it.targetId ? targets.get(it.targetId) : undefined
        return c ? stepWords(it.step, c.name, t?.company ?? c.company, t?.role) : ''
      }
      case 'resource':
        return it.title
      case 'note':
        return noteFrom(coachName(it.coach))
      case 'event':
        return it.name
    }
  }
  /** The path a resource goes to: the one Claude named, the one picked, or the first. */
  const pathFor = (it: Item<'resource'>): Id | undefined => it.pathId ?? picked[it.id] ?? view.paths[0]?.id

  const acceptOf = (it: Item, title: string) => {
    switch (it.kind) {
      case 'job':
        return () =>
          accept(it, async () => {
            const { target, had } = await saveJob(repo, rt, it)
            return { made: target.id, had, toast: had ? hadJob(target.company) : savedJob(target.company) }
          })
      case 'contactStep':
        return () =>
          accept(it, async () => {
            const c = await addStep(repo, it.contactId, title, day)
            return c ? { made: c.id, toast: addedStep(c.name) } : GONE
          })
      case 'resource':
        return () =>
          accept(it, async () => {
            const id = pathFor(it)
            const p = id ? await addResource(repo, it, id, day) : 'gone'
            if (p === 'gone') return GONE
            if (p === 'full') return PATH_FULL
            return { made: p.id, toast: addedResource(it.title, p.goal) }
          })
      case 'note':
        return () => accept(it, async () => ({ toast: KEPT }))
      case 'event':
        return async () => {
          eventItem.current = it
          if (!network.loaded) await network.load()
          event.open({
            name: it.name,
            kind: it.eventKind,
            link: it.link,
            ...(it.date ? { date: it.date } : {}),
            ...(it.time ? { time: it.time } : {}),
            ...(it.place ? { host: it.place } : {}),
            followUp: []
          })
        }
    }
  }

  /** The line an accepted item becomes, with a way to what it made. */
  const doneLine = (it: Item, title: string) => {
    const made = it.accepted?.id
    const [lead, href]: [string, string | null] =
      it.kind === 'job'
        ? [had.has(it.id) ? HAD_JOB : SAVED_JOB, made ? `#/targets/${encodeURIComponent(made)}` : null]
        : it.kind === 'contactStep'
          ? [ADDED_STEP, made ? contactHash(made) : null]
          : it.kind === 'resource'
            ? [addedTo((made && paths.get(made)?.goal) || ''), made ? pathHash(made) : null]
            : it.kind === 'event'
              ? [ADDED_EVENT, NETWORK_HASH]
              : [KEPT_NOTE, null]
    return (
      <p className="ib-done-line">
        <b>{lead}</b> {title}.{' '}
        {href && (
          <a href={href} aria-label={openIt(title)}>
            {OPEN_IT}
          </a>
        )}
      </p>
    )
  }

  const body = (it: Item): ReactNode => {
    const meta: (string | undefined)[] = [when(it)]
    let rest: ReactNode = null
    if (it.kind === 'job') {
      meta.unshift(it.location, it.posted && postedOn(it.posted))
      rest = (
        <>
          {it.says && (
            <q className="ib-quote">
              {POSTING_SAYS} {it.says}
            </q>
          )}
          {it.why && <Said items={[it.why]} byId={byId} onFact={onFact} />}
          <Link href={it.link} />
        </>
      )
    } else if (it.kind === 'contactStep') {
      meta.unshift(contacts.get(it.contactId)?.role)
      rest = it.why && <Said items={[it.why]} byId={byId} onFact={onFact} />
    } else if (it.kind === 'resource') {
      const p = it.pathId ? paths.get(it.pathId) : view.paths.length === 1 ? view.paths[0] : undefined
      meta.unshift(p && forPath(p.goal))
      rest = (
        <>
          {it.says && (
            <q className="ib-quote">
              {PAGE_SAYS} {it.says}
            </q>
          )}
          {it.why && <Said items={[it.why]} byId={byId} onFact={onFact} />}
          <Link href={it.link} />
        </>
      )
    } else if (it.kind === 'note') {
      rest = <Said items={it.text} byId={byId} onFact={onFact} />
    } else {
      meta.unshift([it.date, it.time].filter(Boolean).join(' '), it.place)
      rest = <Link href={it.link} />
    }
    return (
      <>
        <p className="ib-meta">{meta.filter(Boolean).join(' · ')}</p>
        {rest}
      </>
    )
  }

  const item = (it: Item) => {
    const title = titleOf(it)
    if (it.accepted)
      return (
        <li key={it.id} className="ib-item done" data-inbox={it.id}>
          {doneLine(it, title)}
        </li>
      )
    const noPath = it.kind === 'resource' && !it.pathId && view.paths.length === 0
    const choose = it.kind === 'resource' && !it.pathId && view.paths.length > 1
    const hintId = `ib-hint-${it.id}`
    return (
      <li key={it.id} className="ib-item" data-inbox={it.id}>
        <div className="ib-main">
          <p className="ib-title">{title}</p>
          {body(it)}
          {it.leftOut.length > 0 && (
            <LeftOutLine summary={PART_LEFT_OUT}>
              <ul>
                {it.leftOut.map((l, i) => (
                  <li key={i}>{RULE_WORDS[l.rule] ?? RULE_UNKNOWN}</li>
                ))}
              </ul>
            </LeftOutLine>
          )}
          {choose && (
            <Select
              label={PICK_PATH}
              placeholder={null}
              value={paths.get(pathFor(it) ?? '')?.goal ?? ''}
              options={view.paths.map((p) => p.goal)}
              onChange={(goal) => {
                const p = view.paths.find((x) => x.goal === goal)
                if (p) setPicked((x) => ({ ...x, [it.id]: p.id }))
              }}
            />
          )}
          {noPath && (
            <p className="hint" id={hintId}>
              {NO_PATH}
            </p>
          )}
          {itemError?.id === it.id && (
            <p className="ib-error" role="alert">
              {itemError.text}
            </p>
          )}
        </div>
        <div className="ib-actions">
          <Button
            disabled={busy !== null || noPath}
            aria-describedby={noPath ? hintId : undefined}
            aria-label={named(ACCEPT_WORDS[it.kind], title)}
            onClick={() => void acceptOf(it, title)()}
          >
            {ACCEPT_WORDS[it.kind]}
          </Button>
          <Button
            variant="ghost"
            disabled={busy !== null}
            aria-label={named(DISMISS, title)}
            onClick={() => void dismiss(it, title)}
          >
            {DISMISS}
          </Button>
        </div>
      </li>
    )
  }

  return (
    <>
      {top}
      <section className="today-section" aria-label={FROM_CLAUDE}>
        <Card title={<span id={TITLE_ID}>{FROM_CLAUDE}</span>} titleAs="h2" className="ib">
          <p className="ib-lede">{LEDE}</p>
          <SaveError message={error} onDismiss={() => setError(null)} />
          {groups.map(({ kind, items }) => {
            const Icon = ICONS[kind]
            const head = `ib-group-${kind}`
            return (
              <div key={kind} className="ib-group" role="group" aria-labelledby={head}>
                <h3 className="ib-group-title" id={head}>
                  <Icon size={16} aria-hidden />
                  {GROUP_WORDS[kind].title}
                </h3>
                <p className="ib-does">{GROUP_WORDS[kind].does}</p>
                <ul className="ib-list">{items.map(item)}</ul>
              </div>
            )
          })}
          {dropped.length > 0 && (
            <LeftOutLine summary={itemsLeftOut(dropped.length)}>
              <ul>
                {dropped.map((d, i) => (
                  <li key={i}>{DROP_WORDS[d.why]}</li>
                ))}
              </ul>
              {dropIds.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => void clearDropped(dropIds)}>
                  {DISMISS_LEFT_OUT}
                </Button>
              )}
            </LeftOutLine>
          )}
        </Card>
        {event.drawer}
      </section>
    </>
  )
}
