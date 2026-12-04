import { requestBytes } from './chatTurns'
import { LIST_LIMIT, markListFull, MAX_TOOLS } from './limits'
import {
  AiError,
  type AiErrorCode,
  type AiReason,
  type ChatMessage,
  type ChatRequest,
  type ChatResult,
  type Runtime,
  type ToolCall
} from './types'

/**
 * One step of a scripted chat answer: a piece of text passed to `onText`, a pause, a tool call, an error that ends
 * the call, or the length limit, which ends the turn as `truncated`. Plain JSON, so the browser-test seed can carry it.
 */
export type ChatStep =
  | { text: string }
  | { delayMs: number }
  | { toolCall: { name: string; input: Record<string, unknown> } }
  | { error: AiErrorCode; reason?: AiReason }
  | { truncated: true }

/** One scripted answer. Each `chat` call plays the next turn; a turn with tool calls ends `stop: 'tool'`. */
export type ChatTurn = ChatStep[]

/** A chat request as the local runtime saw it. */
interface ChatCall {
  messages: ChatMessage[]
  system?: string
  /** The names of the tools offered. */
  tools: string[]
  /** The request's size as the platform counts it (every turn's text, in UTF-8 bytes). */
  bytes: number
}

export interface LocalSeed {
  ai?: Record<string, unknown | ((prompt: string) => unknown) | AiError>
  /** Scripted chat answers, played in order, one per call. */
  chat?: ChatTurn[]
  pages?: Record<string, string>
  /** Accessibility-tree text per url, as `read_page` returns it. */
  trees?: Record<string, string>
  /** Also offer saved files as browser downloads. Set by the app itself; tests read `saved` instead. */
  download?: boolean
  /** A list returns at most LIST_LIMIT documents and then calls markListFull, as the artifact's store does. */
  capList?: boolean
}

export type LocalRuntime = Runtime & {
  saved: { filename: string; data: Blob | string }[]
  opened: string[]
  /** Every chat request, in order. */
  chatCalls: ChatCall[]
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

/** Waits `ms` with a real timer, or less if the signal stops it first. */
function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve()
    const done = () => {
      clearTimeout(t)
      signal?.removeEventListener('abort', done)
      resolve()
    }
    const t = setTimeout(done, ms)
    signal?.addEventListener('abort', done, { once: true })
  })
}

/** Plays one scripted turn, checking the signal before each step. */
async function play(turn: ChatTurn, req: ChatRequest, nextId: () => string): Promise<ChatResult> {
  let text = ''
  const toolCalls: ToolCall[] = []
  for (const step of turn) {
    if (req.signal?.aborted) return { text, toolCalls: [], stop: 'cancelled' }
    if ('text' in step) {
      text += step.text
      req.onText?.(step.text)
    } else if ('delayMs' in step) await pause(step.delayMs, req.signal)
    else if ('toolCall' in step)
      toolCalls.push({ id: nextId(), name: step.toolCall.name, input: clone(step.toolCall.input) })
    else if ('error' in step) throw new AiError(step.error, undefined, step.reason)
    else return { text, toolCalls: [], stop: 'truncated' }
  }
  if (req.signal?.aborted) return { text, toolCalls: [], stop: 'cancelled' }
  return toolCalls.length ? { text, toolCalls, stop: 'tool' } : { text, toolCalls: [], stop: 'end' }
}

export function localRuntime(seed: LocalSeed = {}): LocalRuntime {
  const cols = new Map<string, Map<string, unknown>>()
  const col = (c: string) => {
    let m = cols.get(c)
    if (!m) cols.set(c, (m = new Map()))
    return m
  }
  const saved: LocalRuntime['saved'] = []
  const opened: string[] = []
  const chatCalls: ChatCall[] = []
  const turns = seed.chat
  let played = 0
  let ids = 0
  const pages = seed.pages ?? {}
  const trees = seed.trees ?? {}
  // With no pages at all there is no browser; with some, an unknown address is a page that could not be opened.
  const none = () => Object.keys(pages).length + Object.keys(trees).length === 0
  return {
    kind: 'local',
    saved,
    opened,
    chatCalls,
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
      },
      chatAvailable: async () => turns !== undefined,
      async chat(req) {
        chatCalls.push({
          messages: clone(req.messages),
          ...(req.system !== undefined ? { system: req.system } : {}),
          tools: (req.tools ?? []).map((t) => t.name),
          bytes: requestBytes(req)
        })
        if (!turns) throw new AiError('unavailable', 'no seeded chat')
        // As the platform does (#541): a call offering more than MAX_TOOLS is refused.
        if ((req.tools ?? []).length > MAX_TOOLS) throw new AiError('failed', `at most ${MAX_TOOLS} tools per call`)
        const turn = turns[played]
        if (!turn) throw new AiError('failed', `no seeded chat turn for call ${played + 1}`)
        played++
        return play(turn, req, () => `call_${++ids}`)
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
        const all = [...col(c).values()]
        const docs = seed.capList ? all.slice(0, LIST_LIMIT) : all
        if (seed.capList && docs.length >= LIST_LIMIT) markListFull(c)
        return docs.map((v) => clone(v) as T)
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
    notifications: {
      available: async () => false,
      state: async () => 'unavailable',
      ask: async () => 'unavailable',
      show: async () => false
    },
    openExternal(url) {
      opened.push(url)
    }
  }
}
