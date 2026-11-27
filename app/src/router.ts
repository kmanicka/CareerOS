import { useMemo, useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' | 'profile' | 'targets' | 'feedback' | 'settings' | 'start' | 'gallery' }
  | { name: 'target'; id: string }
  /** Profile with "Add by hand" open on an achievement in these words (from a line the resume check left out). */
  | { name: 'profile'; add: string }

const FIXED: Record<string, Route['name']> = {
  '#/today': 'today',
  '#/profile': 'profile',
  '#/targets': 'targets',
  '#/feedback': 'feedback',
  '#/settings': 'settings',
  '#/start': 'start',
  '#/gallery': 'gallery'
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
  const add = /^#\/profile\?add=(.*)$/.exec(hash)
  if (add) {
    try {
      const text = decodeURIComponent(add[1]).slice(0, 500)
      return text.trim() ? { name: 'profile', add: text } : { name: 'profile' }
    } catch {
      return { name: 'profile' }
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

export const targetHash = (id: string) => `#/targets/${encodeURIComponent(id)}`
