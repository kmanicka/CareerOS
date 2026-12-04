import { useMemo, useSyncExternalStore } from 'react'

export type Route =
  /** The home address: the most recent conversation, Getting started for a new person, or Today. */
  | { name: 'home' }
  | {
      name:
        | 'today'
        | 'profile'
        | 'targets'
        | 'network'
        | 'networkImport'
        | 'learn'
        | 'coaches'
        | 'settings'
        | 'start'
        | 'gallery'
        | 'sample'
        | 'permissions'
    }
  | { name: 'target'; id: string }
  /** A coach's page (PRD v2.5 6.1). */
  | { name: 'coach'; id: string }
  /** A contact's page in Network (PRD v2.5 7.1). */
  | { name: 'contact'; id: string }
  /** A learning path's page in Learn (PRD v2.5 8.1). */
  | { name: 'path'; id: string }
  /** The coach editor (#521): a coach's (`id`), or a new one (`id` null). */
  | { name: 'coachEdit'; id: string | null }
  /**
   * A conversation: one that is stored (`id`), or a new one (`id` null) that starts with `coach`. With `job`, the
   * conversation about that job, opened or started (one per job); `fit` reads its fit once it is open, and `followUp`
   * drafts a follow-up on it (from Today).
   */
  | {
      name: 'chat'
      id: string | null
      coach?: string
      job?: string
      fit?: boolean
      followUp?: boolean
      flags?: boolean
      /** Draft the referral ask to the contact at the job’s company (from Draft a note on a contact’s page). */
      referral?: boolean
      /** A new Networking coach conversation that drafts a note about the search to this contact (This week, #526). */
      note?: string
    }
  /** Profile with "Add by hand" open on an achievement in these words (from a line the resume check left out). */
  | { name: 'profile'; add: string }
  /** Profile with "Describe in your own words" open on one record, for one job requirement. */
  | { name: 'profile'; bridge: { id: string; for?: string } }
  /** Profile with "Add by hand" open and empty, for a record only the person can write (a career break). */
  | { name: 'profile'; hand: true }
  /** Profile with "Add a career break" open (from Things a reader may ask about). */
  | { name: 'profile'; addBreak: true }
  /** Settings with focus on its Your data section (from Today's backup reminder). */
  | { name: 'settings'; data: true }
  /** Settings with focus on its Feedback section (the 2.x Feedback page's address, #511). */
  | { name: 'settings'; feedback: true }
  /** Settings with focus on its Diagnostics section (from the set-replies note, #517). */
  | { name: 'settings'; diagnostics: true }

const FIXED: Record<string, Route['name']> = {
  '': 'home',
  '#': 'home',
  '#/': 'home',
  '#/today': 'today',
  '#/profile': 'profile',
  '#/targets': 'targets',
  // Jobs is called Jobs on screen, so its address may be typed as #/jobs too.
  '#/jobs': 'targets',
  '#/network': 'network',
  '#/network/import': 'networkImport',
  '#/learn': 'learn',
  '#/coaches': 'coaches',
  '#/settings': 'settings',
  '#/start': 'start',
  '#/gallery': 'gallery',
  '#/sample': 'sample',
  '#/permissions': 'permissions'
}

/**
 * Reads a hash address. Anything that is not an address of ours, including a bad percent-escape, is Today.
 * @internal test seam
 */
export function parseRoute(hash: string): Route {
  // The component gallery is for building the app; the release has none, so its address is Today there.
  if (__RELEASE__ && hash === '#/gallery') return { name: 'today' }
  const fixed = FIXED[hash]
  if (fixed) return { name: fixed } as Route
  const bridge = /^#\/profile\?bridge=([^&]+)(?:&for=(.*))?$/.exec(hash)
  if (bridge) {
    try {
      const id = decodeURIComponent(bridge[1])
      const req = bridge[2] ? decodeURIComponent(bridge[2]).slice(0, 300) : ''
      return { name: 'profile', bridge: { id, ...(req.trim() ? { for: req } : {}) } }
    } catch {
      return { name: 'profile' }
    }
  }
  if (hash === '#/profile?hand') return { name: 'profile', hand: true }
  if (hash === '#/profile?break') return { name: 'profile', addBreak: true }
  if (hash === YOUR_DATA_HASH) return { name: 'settings', data: true }
  // Feedback is a section of Settings since 2.5 (D9); its old address opens it there.
  if (hash === '#/feedback') return { name: 'settings', feedback: true }
  if (hash === DIAGNOSTICS_HASH) return { name: 'settings', diagnostics: true }
  const add = /^#\/profile\?add=(.*)$/.exec(hash)
  if (add) {
    try {
      const text = decodeURIComponent(add[1]).slice(0, 500)
      return text.trim() ? { name: 'profile', add: text } : { name: 'profile' }
    } catch {
      return { name: 'profile' }
    }
  }
  const job = /^#\/c\/new\?job=([^&]+)(?:&then=(fit|follow-up|flags|referral))?$/.exec(hash)
  if (job) {
    try {
      const then =
        job[2] === 'fit'
          ? { fit: true }
          : job[2] === 'follow-up'
            ? { followUp: true }
            : job[2] === 'flags'
              ? { flags: true }
              : job[2] === 'referral'
                ? { referral: true }
                : {}
      return { name: 'chat', id: null, job: decodeURIComponent(job[1]), ...then }
    } catch {
      return { name: 'today' }
    }
  }
  if (hash === NEW_COACH_HASH) return { name: 'coachEdit', id: null }
  const coach = /^#\/coaches\/([^/?]+)(\/edit)?$/.exec(hash)
  if (coach) {
    try {
      const id = decodeURIComponent(coach[1])
      return coach[2] ? { name: 'coachEdit', id } : { name: 'coach', id }
    } catch {
      return { name: 'coaches' }
    }
  }
  const contact = /^#\/network\/([^/?]+)$/.exec(hash)
  if (contact) {
    try {
      return { name: 'contact', id: decodeURIComponent(contact[1]) }
    } catch {
      return { name: 'network' }
    }
  }
  const path = /^#\/learn\/([^/?]+)$/.exec(hash)
  if (path) {
    try {
      return { name: 'path', id: decodeURIComponent(path[1]) }
    } catch {
      return { name: 'learn' }
    }
  }
  const note = /^#\/c\/new\?coach=networking&note=([^&]+)$/.exec(hash)
  if (note) {
    try {
      return { name: 'chat', id: null, coach: 'networking', note: decodeURIComponent(note[1]) }
    } catch {
      return { name: 'today' }
    }
  }
  // A person's own coach's id is `coach_` and letters, digits and underscores (model/ids.ts).
  const chat = /^#\/c\/([^/?]+)(?:\?coach=([A-Za-z0-9_-]+))?$/.exec(hash)
  if (chat) {
    if (chat[1] === 'new') return { name: 'chat', id: null, ...(chat[2] ? { coach: chat[2] } : {}) }
    try {
      return { name: 'chat', id: decodeURIComponent(chat[1]) }
    } catch {
      return { name: 'today' }
    }
  }
  const m = /^#\/targets\/([^/]+)$/.exec(hash)
  if (m) {
    try {
      return { name: 'target', id: decodeURIComponent(m[1]) }
    } catch {
      return { name: 'today' }
    }
  }
  return { name: 'today' }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

/** The current hash address and what it means. */
export function useRoute(): { hash: string; route: Route } {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return { hash, route: useMemo(() => parseRoute(hash), [hash]) }
}

export const navigate = (hash: string) => {
  location.hash = hash
}

/** Changes the address without adding a history entry, so Back does not return to a page that only redirects. */
export function redirect(hash: string) {
  history.replaceState(null, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Settings, with focus on its Your data section. */
export const YOUR_DATA_HASH = '#/settings?data'
/** Settings, with focus on its Diagnostics section. */
export const DIAGNOSTICS_HASH = '#/settings?diagnostics'
/** The Coaches list, a coach's page, its editor and a new coach's (#521). */
export const COACHES_HASH = '#/coaches'
export const NEW_COACH_HASH = '#/coaches/new'
/** The Network tab, and a contact's page there. */
export const NETWORK_HASH = '#/network'
/** Import LinkedIn connections (#528). */
export const NETWORK_IMPORT_HASH = '#/network/import'
/** The Learn tab, and a learning path's page there. */
export const LEARN_HASH = '#/learn'
export const pathHash = (id: string) => `#/learn/${encodeURIComponent(id)}`
export const contactHash = (id: string) => `#/network/${encodeURIComponent(id)}`
export const coachHash = (id: string) => `#/coaches/${encodeURIComponent(id)}`
export const coachEditHash = (id: string) => `#/coaches/${encodeURIComponent(id)}/edit`
/** A new conversation with this coach. */
export const coachChatHash = (id: string) => `#/c/new?coach=${encodeURIComponent(id)}`
export const chatHash = (id: string) => `#/c/${encodeURIComponent(id)}`
/** The conversation about one job: opened if there is one, started if not. `fit` reads the fit once it is open. */
export const jobChatHash = (targetId: string, fit = false) =>
  `#/c/new?job=${encodeURIComponent(targetId)}${fit ? '&then=fit' : ''}`
/** The conversation about one job, opened or started, with a follow-up drafted in it. */
/** The conversation about one job, with Things a reader may ask about shown in it (when tailoring a resume). */
export const jobFlagsHash = (targetId: string) => `#/c/new?job=${encodeURIComponent(targetId)}&then=flags`
export const jobFollowUpHash = (targetId: string) => `#/c/new?job=${encodeURIComponent(targetId)}&then=follow-up`
/** The conversation about one job, opened or started, with the referral ask to the contact there drafted in it. */
/** A new Networking coach conversation that drafts a note about the search to one contact (This week, #526). */
export const contactNoteHash = (contactId: string) => `#/c/new?coach=networking&note=${encodeURIComponent(contactId)}`
export const jobReferralHash = (targetId: string) => `#/c/new?job=${encodeURIComponent(targetId)}&then=referral`
