// Removing a contact (PRD v2.5 7, #524, the owner's decision): its interactions go with it, and so does its id in
// every event's follow-up list. Undo puts all of it back.
import { newId } from './ids'
import type { Repo } from './repo'
import type { Contact, Id, Interaction, InteractionKind } from './types'

/** What removing a contact took away, kept for Undo. */
export interface RemovedContact {
  contact: Contact
  interactions: Interaction[]
  /** The events that listed the contact to follow up with, by id, with their follow-up list as it was. */
  events: { id: Id; followUp: Id[] }[]
}

/**
 * Removes a contact, then its lines in the network log, then its id from the events' follow-up lists. Says what was
 * removed, for Undo, or null when there was no such contact.
 */
export async function removeContact(repo: Repo, id: Id): Promise<RemovedContact | null> {
  const contact = await repo.contacts.get(id)
  if (!contact) return null
  const [allLines, allEvents] = await Promise.all([repo.interactions.all(), repo.events.all()])
  const interactions = allLines.filter((i) => i.contactId === id)
  const listed = allEvents.filter((e) => e.followUp.includes(id))
  await repo.contacts.remove(id)
  for (const i of interactions) await repo.interactions.remove(i.id)
  for (const e of listed) await repo.events.put({ ...e, followUp: e.followUp.filter((x) => x !== id) })
  return { contact, interactions, events: listed.map((e) => ({ id: e.id, followUp: e.followUp })) }
}

/**
 * Undo: the contact as it was, its log lines, and its place in each event's follow-up list. An event removed since is
 * left removed; one changed since keeps its changes, with the contact back where it was in the list.
 */
export async function putBackContact(repo: Repo, removed: RemovedContact): Promise<void> {
  const { rev: _rev, ...contact } = removed.contact
  void _rev
  await repo.contacts.put(contact)
  for (const i of removed.interactions) {
    const { rev: _r, ...line } = i
    void _r
    await repo.interactions.put(line)
  }
  const id = removed.contact.id
  for (const was of removed.events) {
    const now = await repo.events.get(was.id)
    if (!now || now.followUp.includes(id)) continue
    // The order it had, with anyone added since at the end.
    const followUp = [...was.followUp.filter((x) => x === id || now.followUp.includes(x))]
    for (const x of now.followUp) if (!followUp.includes(x)) followUp.push(x)
    await repo.events.put({ ...now, followUp })
  }
}

/** What logging an interaction did, kept for Undo: the new line, and the contact as it was. */
export interface Logged {
  line: Interaction
  was: Contact
}

/**
 * Logs an interaction (PRD v2.5 7.2, #525): the line, with its note (kept in `private` by the repo), then the contact's
 * Last contact moved to its day when that is later, and the next step set to `nextStep` (null clears it; undefined
 * leaves it). When the contact can't be saved, the line is taken back, so the log and Last contact never disagree.
 */
export async function logInteraction(
  repo: Repo,
  contact: Contact,
  entry: { kind: InteractionKind; date: string; note?: string },
  nextStep?: Contact['nextStep'] | null
): Promise<Logged> {
  const at = new Date().toISOString()
  const line: Interaction = { id: newId('interaction'), contactId: contact.id, ...entry, addedAt: at, updatedAt: at }
  await repo.interactions.put(line)
  try {
    const { nextStep: step, ...rest } = contact
    const next = nextStep === undefined ? step : (nextStep ?? undefined)
    const later = !contact.lastContact || entry.date > contact.lastContact
    await repo.contacts.put({
      ...rest,
      lastContact: later ? entry.date : contact.lastContact,
      ...(next ? { nextStep: next } : {}),
      updatedAt: at
    })
  } catch (e) {
    await repo.interactions.remove(line.id)
    throw e
  }
  return { line, was: contact }
}

/**
 * Undo: removes the line, and gives the contact back its Last contact and next step as they were, keeping any other
 * change made since. A contact removed since stays removed.
 */
export async function unlogInteraction(repo: Repo, logged: Logged): Promise<void> {
  await repo.interactions.remove(logged.line.id)
  const now = await repo.contacts.get(logged.was.id)
  if (!now) return
  const { lastContact: _l, nextStep: _s, ...rest } = now
  void [_l, _s]
  const { lastContact, nextStep } = logged.was
  await repo.contacts.put({
    ...rest,
    ...(lastContact ? { lastContact } : {}),
    ...(nextStep ? { nextStep } : {}),
    updatedAt: new Date().toISOString()
  })
}
