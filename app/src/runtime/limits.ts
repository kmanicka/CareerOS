// The store returns at most 1,000 documents for one list. When a list comes back that full, some may be missing,
// so it is logged once and every screen that listens shows the shared banner.
export const LIST_LIMIT = 1000

let full = false
const listeners = new Set<() => void>()

export function markListFull(collection: string): void {
  if (full) return
  full = true
  console.warn(
    `CareerOS: the ${collection} list returned ${LIST_LIMIT} items, the most one read can return. Some may be missing.`
  )
  listeners.forEach((fn) => fn())
}
export const listFull = (): boolean => full
export function onListFull(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
/** @internal test seam */
export function resetListFull(): void {
  full = false
}
