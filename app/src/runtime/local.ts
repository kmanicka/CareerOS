import { AiError, type Runtime } from './types'

export interface LocalSeed {
  ai?: Record<string, unknown | ((prompt: string) => unknown) | AiError>
  pages?: Record<string, string>
  /** Accessibility-tree text per url, as `read_page` returns it. */
  trees?: Record<string, string>
  /** Also offer saved files as browser downloads. Set by the app itself; tests read `saved` instead. */
  download?: boolean
}

export type LocalRuntime = Runtime & {
  saved: { filename: string; data: Blob | string }[]
  opened: string[]
}

/** The file offered as a browser download, as the page would do it. */
function offer(filename: string, data: Blob | string) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)))

export function localRuntime(seed: LocalSeed = {}): LocalRuntime {
  const cols = new Map<string, Map<string, unknown>>()
  const col = (c: string) => {
    let m = cols.get(c)
    if (!m) cols.set(c, (m = new Map()))
    return m
  }
  const saved: LocalRuntime['saved'] = []
  const opened: string[] = []
  const pages = seed.pages ?? {}
  const trees = seed.trees ?? {}
  // With no pages at all there is no browser; with some, an unknown address is a page that could not be opened.
  const none = () => Object.keys(pages).length + Object.keys(trees).length === 0
  return {
    kind: 'local',
    saved,
    opened,
    ai: {
      available: async () => true,
      maxPromptBytes: async () => 200_000,
      async json(task, prompt) {
        if (!seed.ai || !Object.prototype.hasOwnProperty.call(seed.ai, task)) {
          throw new AiError('unavailable', `no seeded answer for ${task}`)
        }
        const entry = seed.ai[task]
        if (entry instanceof AiError) throw entry
        return typeof entry === 'function' ? (entry as (p: string) => unknown)(prompt) : entry
      }
    },
    store: {
      async get<T>(c: string, id: string) {
        const v = col(c).get(id)
        return v === undefined ? null : (clone(v) as T)
      },
      async put<T>(c: string, id: string, doc: T) {
        col(c).set(id, clone(doc))
      },
      async remove(c, id) {
        col(c).delete(id)
      },
      async list<T>(c: string) {
        return [...col(c).values()].map((v) => clone(v) as T)
      }
    },
    browser: {
      available: async () => Object.keys(pages).length + Object.keys(trees).length > 0,
      async readPage(url) {
        if (!Object.prototype.hasOwnProperty.call(pages, url))
          throw new Error(none() ? 'browser-unavailable' : 'page-not-found')
        return { url, text: pages[url] }
      },
      async readTree(url) {
        if (!Object.prototype.hasOwnProperty.call(trees, url))
          throw new Error(none() ? 'browser-unavailable' : 'page-not-found')
        return trees[url]
      }
    },
    files: {
      async save(filename, data) {
        saved.push({ filename, data })
        if (seed.download) offer(filename, data)
        return true
      }
    },
    install: { state: async () => 'unavailable', request: async () => {} },
    openExternal(url) {
      opened.push(url)
    }
  }
}
