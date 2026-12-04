import { createStore } from 'zustand'
import { spellingsOf } from '../../domain/contacts'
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
import type { Contact, Direction, EligibilityAnswer, FitRead, Id, Interaction, Rec, Target } from '../../model/types'
import { MAX_CONTACTS } from '../../runtime/limits'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { AT_LIMIT } from './copy'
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

export interface NetworkState extends AsyncSlice {
  loadError: boolean
  contacts: Contact[]
  /** The network log, every contact's, with the notes (shown only on the contact's page). */
  interactions: Interaction[]
  /** The saved jobs, with what each one's verdict is drawn from: its latest fit read, the records, answers and direction. */
  targets: Target[]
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
}

/** The Network tab and a contact's page (PRD v2.5 7.1, 7.4). */
function createNetworkStore(repo: Repo) {
  return createStore<NetworkState>()((set, get) => {
    const refresh = async () => {
      const [contacts, interactions, targets, reads, records, answers, direction] = await Promise.all([
        repo.contacts.all(),
        repo.interactions.all(),
        repo.targets.all(),
        repo.fitReads.all(),
        repo.records.all(),
        repo.answers(),
        repo.direction()
      ])
      const fits = new Map<Id, FitRead>()
      for (const f of reads) {
        const had = fits.get(f.targetId)
        if (!had || f.createdAt > had.createdAt) fits.set(f.targetId, f)
      }
      set({ contacts, interactions, targets, fits, records, answers, direction, loaded: true, loadError: false })
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    return {
      ...asyncSlice(set),
      loadError: false,
      contacts: [],
      interactions: [],
      targets: [],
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
      unlog: (logged) => runSave(ctx, () => unlogInteraction(repo, logged))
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
