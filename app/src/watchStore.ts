// Not built on state/async: this wraps the runtime's store so the shell hears about writes. It holds no state.
import type { Runtime } from './runtime/types'

/** The same runtime, telling `onWrite` after every save or removal, so the shell can keep its name and counts current. */
export function watchStore(rt: Runtime, onWrite: () => void): Runtime {
  // Each call goes to rt.store as it is now, so a store that is swapped or wrapped later is still the one used.
  const done = <T>(p: Promise<T>) => p.finally(onWrite)
  return {
    ...rt,
    store: {
      get: (c, id) => rt.store.get(c, id),
      list: (c) => rt.store.list(c),
      put: (c, id, doc) => done(rt.store.put(c, id, doc)),
      remove: (c, id) => done(rt.store.remove(c, id))
    }
  }
}
