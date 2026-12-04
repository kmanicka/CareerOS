import { createStore } from 'zustand'
import { AiError } from '../../ai/errors'
import { assertFits } from '../../ai/size'
import { runTask } from '../../ai/task'
import { rankWeek } from '../../ai/tasks/rankWeek'
import { spellingsOf } from '../../domain/contacts'
import { weekSeen, type WeekStep } from '../../domain/week'
import { newId } from '../../model/ids'
import {
  logInteraction,
  putBackContact,
  removeContact,
  unlogInteraction,
  type Logged,
  type RemovedContact
} from '../../model/network'
import type { Repo } from '../../model/repo'
import type {
  Contact,
  Direction,
  EligibilityAnswer,
  FitRead,
  Id,
  Interaction,
  NetworkEvent,
  Rec,
  Target
} from '../../model/types'
import type { AiReason, Runtime } from '../../runtime/types'
import { MAX_CONTACTS } from '../../runtime/limits'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { AT_LIMIT, overLimit } from './copy'
import { contactOf, isHad, type Connection } from './linkedin'
import {
  cleanForm,
  cleanLog,
  jobsAt,
  withFields,
  type ContactForm,
  type LogForm,
  type LogProblem,
  type Problem
} from './network'
import { cleanEvent, withEventFields, type EventForm, type EventProblem } from './events'

/** This week's order (#526): Claude's, with its checked why for some steps, or code's (`reason`: why not Claude's). */
interface WeekOrder {
  keys: string[]
  why: Record<string, string>
  by: 'claude' | 'code'
  reason?: AiReason
}

export interface NetworkState extends AsyncSlice {
  loadError: boolean
  contacts: Contact[]
  /** The network log, every contact's, with the notes (shown only on the contact's page). */
  interactions: Interaction[]
  /** The saved jobs, with what each one's verdict is drawn from: its latest fit read, the records, answers and direction. */
  targets: Target[]
  events: NetworkEvent[]
  fits: Map<Id, FitRead>
  records: Rec[]
  answers: EligibilityAnswer[]
  direction: Direction | null
  load(): Promise<void>
  /** Adds a contact, or saves one with `id`: its id when saved, what's missing, or null when the save failed. */
  save(form: ContactForm, id?: Id): Promise<{ id: Id } | { problem: Problem } | null>
  /** Removes a contact with its log lines and its place on events (model/network.ts): what went, for Undo. */
  remove(id: Id): Promise<RemovedContact | null>
  /** Undo: puts back all a removal took. */
  putBack(removed: RemovedContact): Promise<boolean>
  /** Logs an interaction with a contact (#525): what was done, for Undo; what's wrong; or null when the save failed. */
  log(contactId: Id, form: LogForm, today: string): Promise<{ logged: Logged } | { problem: LogProblem } | null>
  /** Undo: takes the line back, and the contact's Last contact and next step as they were. */
  unlog(logged: Logged): Promise<boolean>
  week: WeekOrder | null
  /** Claude is putting This week's steps in order. */
  ranking: boolean
  /**
   * Asks Claude to order This week's steps, unless they were ordered already (a step done since needs no new order);
   * code's order, with the reason, when Claude can't.
   */
  rankWeek(rt: Runtime, steps: WeekStep[], today: string): Promise<void>
  /** Sets whether the person is going to an event: Done on an event step, and its Undo. */
  setGoing(eventId: Id, going: NetworkEvent['going']): Promise<boolean>
  /** Adds an event, or saves one with `id` (#527): its id when saved, what's wrong, or null when the save failed. */
  saveEvent(form: EventForm, id?: Id): Promise<{ id: Id } | { problem: EventProblem } | null>
  /** Removes an event: the event as it was, for Undo, or null. */
  removeEvent(id: Id): Promise<NetworkEvent | null>
  /** Undo: puts a removed event back. */
  putBackEvent(e: NetworkEvent): Promise<boolean>
  /**
   * Adds the picked LinkedIn connections as contacts (#528): the new contacts, and the picked ones already in the
   * contacts by then (not added again); null when nothing was saved. Past MAX_CONTACTS nothing is added, and it says so.
   */
  importPeople(rows: Connection[]): Promise<{ added: Contact[]; had: Connection[] } | null>
}

/** The Network tab and a contact's page (PRD v2.5 7.1, 7.4). */
function createNetworkStore(repo: Repo) {
  return createStore<NetworkState>()((set, get) => {
    const refresh = async () => {
      const [contacts, interactions, targets, reads, records, answers, direction, events] = await Promise.all([
        repo.contacts.all(),
        repo.interactions.all(),
        repo.targets.all(),
        repo.fitReads.all(),
        repo.records.all(),
        repo.answers(),
        repo.direction(),
        repo.events.all()
      ])
      const fits = new Map<Id, FitRead>()
      for (const f of reads) {
        const had = fits.get(f.targetId)
        if (!had || f.createdAt > had.createdAt) fits.set(f.targetId, f)
      }
      set({
        contacts,
        interactions,
        targets,
        events,
        fits,
        records,
        answers,
        direction,
        loaded: true,
        loadError: false
      })
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    return {
      ...asyncSlice(set),
      loadError: false,
      contacts: [],
      interactions: [],
      targets: [],
      events: [],
      fits: new Map(),
      records: [],
      answers: [],
      direction: null,
      load: withLoad(ctx),
      async save(form, id) {
        const s = get()
        const linkable = jobsAt(form.company, s.targets, spellingsOf(s.records)).map((t) => t.id)
        const clean = cleanForm(form, linkable)
        if (!clean.ok) return { problem: clean.problem }
        const at = new Date().toISOString()
        const had = id ? s.contacts.find((c) => c.id === id) : undefined
        const contact: Contact = had
          ? withFields(had, clean.fields, at)
          : { id: newId('contact'), ...clean.fields, addedAt: at, updatedAt: at }
        const ok = await runSave(ctx, async () => {
          // At the most CareerOS keeps, a new contact is refused; Add a contact says so before this.
          if (!had && (await repo.contacts.all()).length >= MAX_CONTACTS) {
            set({ saveError: AT_LIMIT })
            return false
          }
          await repo.contacts.put(contact)
        })
        return ok ? { id: contact.id } : null
      },
      async remove(id) {
        let gone = null as RemovedContact | null
        const ok = await runSave(ctx, async () => {
          gone = await removeContact(repo, id)
        })
        return ok ? gone : null
      },
      putBack: (removed) => runSave(ctx, () => putBackContact(repo, removed)),
      async log(contactId, form, today) {
        const clean = cleanLog(form, today)
        if (!clean.ok) return { problem: clean.problem }
        const c = get().contacts.find((x) => x.id === contactId)
        if (!c) return null
        let logged = null as Logged | null
        const ok = await runSave(ctx, async () => {
          logged = await logInteraction(repo, c, clean.entry, clean.nextStep)
        })
        return ok && logged ? { logged } : null
      },
      unlog: (logged) => runSave(ctx, () => unlogInteraction(repo, logged)),
      week: null,
      ranking: false,
      async rankWeek(rt, steps, today) {
        const keys = steps.map((x) => x.key)
        const had = get().week
        if (get().ranking || !keys.length || (had && keys.every((k) => had.keys.includes(k)))) return
        const byCode = (reason?: AiReason): WeekOrder => ({ keys, why: {}, by: 'code', ...(reason ? { reason } : {}) })
        set({ ranking: true })
        try {
          if (!(await rt.ai.available())) return set({ week: byCode('no-sample') })
          const input = { steps: weekSeen(steps, get().contacts, today) }
          await assertFits(rt, rankWeek.prompt(input))
          const out = await runTask(rt, rankWeek, input)
          const why: Record<string, string> = {}
          for (const x of out.steps) if (x.why) why[x.key] = x.why
          set({ week: { keys: out.steps.map((x) => x.key), why, by: 'claude' } })
        } catch (e) {
          set({ week: byCode(e instanceof AiError ? e.reason : undefined) })
        } finally {
          set({ ranking: false })
        }
      },
      setGoing: (eventId, going) =>
        runSave(ctx, async () => {
          const e = await repo.events.get(eventId)
          if (!e) return false
          const { going: _g, ...rest } = e
          void _g
          await repo.events.put({ ...rest, ...(going ? { going } : {}), updatedAt: new Date().toISOString() })
        }),
      async saveEvent(form, id) {
        const s = get()
        const clean = cleanEvent(
          form,
          s.contacts.map((c) => c.id)
        )
        if (!clean.ok) return { problem: clean.problem }
        const at = new Date().toISOString()
        const had = id ? s.events.find((e) => e.id === id) : undefined
        const event: NetworkEvent = had
          ? withEventFields(had, clean.fields, at)
          : { id: newId('event'), ...clean.fields, addedAt: at, updatedAt: at }
        const ok = await runSave(ctx, () => repo.events.put(event))
        return ok ? { id: event.id } : null
      },
      async removeEvent(id) {
        const e = get().events.find((x) => x.id === id)
        if (!e) return null
        return (await runSave(ctx, () => repo.events.remove(id))) ? e : null
      },
      putBackEvent: (e) =>
        runSave(ctx, async () => {
          const { rev: _r, ...event } = e
          void _r
          await repo.events.put(event)
        }),
      async importPeople(rows) {
        let out = null as { added: Contact[]; had: Connection[] } | null
        const ok = await runSave(ctx, async () => {
          const now = await repo.contacts.all()
          const spellings = spellingsOf(get().records)
          const had = rows.filter((r) => isHad(r, now, spellings))
          const fresh = rows.filter((r) => !had.includes(r))
          if (now.length + fresh.length > MAX_CONTACTS) {
            set({ saveError: overLimit(now.length, fresh.length) })
            return false
          }
          const at = new Date().toISOString()
          const added: Contact[] = []
          for (const r of fresh) {
            const c = contactOf(r, newId('contact'), at)
            await repo.contacts.put(c)
            added.push(c)
          }
          out = { added, had }
        })
        return ok ? out : null
      }
    }
  })
}

const stores = new WeakMap<Repo, ReturnType<typeof createNetworkStore>>()
/**
 * The one store for a repo, so the Network tab and a contact's page share it: Undo on the tab after Remove on a page
 * shows the contact again at once. Each screen reads again when it opens.
 */
export function networkStoreFor(repo: Repo) {
  let s = stores.get(repo)
  if (!s) stores.set(repo, (s = createNetworkStore(repo)))
  return s
}
