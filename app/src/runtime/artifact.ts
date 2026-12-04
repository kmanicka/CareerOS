import { LIST_LIMIT, markListFull, MAX_TOOLS } from './limits'
import { bytes, requestBytes, turnsOf } from './chatTurns'
import type { Capabilities, CapabilityName, ChatSample, Claude, ContentBlock, SampleTool } from './platform'
import {
  AiError,
  type AiReason,
  type ChatRequest,
  type ChatResult,
  type NotifyState,
  type Runtime,
  type ToolCall
} from './types'

const code = (e: unknown): string | undefined =>
  e && typeof e === 'object' ? (e as { code?: string }).code : undefined

const SAFE = /^[A-Za-z0-9_\-:@+]$/
const MAX_SEGMENT = 200

/** 128-bit non-cryptographic digest (four seeded FNV-1a lanes) for over-long ids. */
function digest(bytes: Uint8Array): string {
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b1, 0x85ebca6b]
  return seeds
    .map((seed) => {
      let h = seed >>> 0
      for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0
      return h.toString(16).padStart(8, '0')
    })
    .join('')
}

/**
 * Maps any id to one valid db path segment, injectively. Safe characters pass
 * through; every other UTF-8 byte (including '~', '.', quotes, brackets) becomes
 * ~XX, so '~' is always followed by two hex digits. The empty id is a bare '~'.
 * An id whose encoding exceeds the segment limit keeps a prefix, then '~~' (which
 * no normal encoding contains) and a digest of the whole id.
 */
function docId(id: string): string {
  if (id === '') return '~'
  const enc = new TextEncoder()
  const pieces = [...id].map((ch) =>
    SAFE.test(ch) ? ch : [...enc.encode(ch)].map((b) => '~' + b.toString(16).toUpperCase().padStart(2, '0')).join('')
  )
  const full = pieces.join('')
  if (full.length <= MAX_SEGMENT) return full
  let prefix = ''
  for (const p of pieces) {
    if (prefix.length + p.length > 150) break
    prefix += p
  }
  return `${prefix}~~${digest(enc.encode(id))}`
}

function mapAiError(e: unknown): AiError {
  if (e instanceof AiError) return e
  switch (code(e)) {
    case 'not_granted':
      return new AiError('declined', undefined, 'not_granted')
    case 'sampling_disabled':
    case 'not_declared':
    case 'tools_unavailable':
    case 'capability_disabled':
    case 'capability_removed':
      return new AiError('unavailable', undefined, code(e) as AiReason)
    case 'cancelled':
      return new AiError('cancelled')
    case 'rate_limited':
      return new AiError('rate-limited')
    case 'prompt_too_large':
      return new AiError('too-long')
    default:
      return new AiError('failed', e instanceof Error ? e.message : undefined)
  }
}

/**
 * `sample` runs page tools itself and keeps going until it answers. The app runs its own tool rounds, so the first
 * round that calls a tool ends the call: each `execute` records its call and waits, and once that round's calls are in
 * (a task later), the call is stopped and resolves `stop: 'tool'`. Claude is never sent a result from here.
 */
async function chatOver(sample: ChatSample, req: ChatRequest, nextId: () => string): Promise<ChatResult> {
  const turns = turnsOf(req)
  const { maxPromptBytes, tools: cap } = await sample.limits()
  if (requestBytes(req) > maxPromptBytes) throw new AiError('too-long')
  // The platform refuses more tools than it allows (#541); ai/chat.ts never offers more, and this says so plainly if it did.
  const most = cap?.maxCount ?? MAX_TOOLS
  if ((req.tools?.length ?? 0) > most) throw new AiError('failed', `at most ${most} tools per call`)

  const inner = new AbortController()
  let stopped = false
  const stop = () => {
    stopped = true
    inner.abort()
  }
  if (req.signal?.aborted) stop()
  else req.signal?.addEventListener('abort', stop, { once: true })

  const toolCalls: ToolCall[] = []
  let text = ''
  const tools: SampleTool[] | undefined = req.tools?.length
    ? req.tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        execute(input, context) {
          if (!toolCalls.length) setTimeout(() => inner.abort(), 0)
          toolCalls.push({ id: nextId(), name: t.name, input: { ...input } })
          return new Promise((_, reject) =>
            context.signal.addEventListener('abort', () => reject(new Error('stopped')), { once: true })
          )
        }
      }))
    : undefined

  try {
    const res = await sample(turns, {
      modelTier: req.tier ?? 'default',
      signal: inner.signal,
      cache: false,
      onText: ({ delta }) => {
        text += delta
        req.onText?.(delta)
      },
      ...(tools ? { tools } : {})
    })
    if (toolCalls.length) return { text: res.text, toolCalls, stop: 'tool' }
    return { text: res.text, toolCalls: [], stop: res.truncated ? 'truncated' : 'end' }
  } catch (e) {
    if (code(e) === 'cancelled') {
      const partial = (e as { text?: string }).text ?? text
      if (stopped) return { text: partial, toolCalls: [], stop: 'cancelled' }
      if (toolCalls.length) return { text: partial, toolCalls, stop: 'tool' }
    }
    throw mapAiError(e)
  } finally {
    req.signal?.removeEventListener('abort', stop)
  }
}

const NOTIFY: readonly string[] = ['granted', 'prompt', 'denied']
const asNotify = (s: unknown): NotifyState => (NOTIFY.includes(s as string) ? (s as NotifyState) : 'unavailable')

function textOf(raw: unknown): string {
  const res = raw as { content?: ContentBlock[]; payload?: unknown } | null | undefined
  const t = ((res && res.content) || [])
    .filter((b) => b && b.type === 'text')
    .map((b) => b.text)
    .join('\n')
  if (t) return t
  const p = res && res.payload
  return typeof p === 'string' ? p : p == null ? '' : JSON.stringify(p)
}

export async function artifactRuntime(claude: Claude): Promise<Runtime> {
  const ask = <K extends CapabilityName>(name: K) =>
    claude.use(name).then(
      (c) => (c ?? null) as Capabilities[K] | null,
      () => null
    )
  const [sample, db, user, desktop, downloads, mcp] = await Promise.all([
    ask('sample'),
    ask('db'),
    ask('user'),
    ask('desktop'),
    ask('downloads'),
    ask('mcp')
  ])
  // Turns, streaming and tools come with the callable sample(input, opts); a runtime with only sample.json cannot chat.
  const chatSample = typeof sample === 'function' ? (sample as ChatSample) : null
  let calls = 0
  const nextId = () => `call_${++calls}`
  const uid: string | null = user ? ((await Promise.resolve(user.id()).catch(() => null)) ?? null) : null

  const collection = (col: string) => {
    if (!db || !uid) throw new Error('store-unavailable')
    return db.collection(`data/users/${uid}/careeros/${col}`)
  }
  const notifyState = async (): Promise<NotifyState> =>
    desktop?.notification && desktop.permissions
      ? asNotify(await desktop.permissions.state('notifications').catch(() => null))
      : 'unavailable'
  const SERVER = 'host:claude_browser'
  // Whether the browser server answers here. Asked once and remembered; asked again after a read fails.
  let reachable: Promise<boolean> | null = null
  const probe = (): Promise<boolean> => {
    if (!mcp) return Promise.resolve(false)
    if (typeof mcp.listTools !== 'function') return Promise.resolve(true)
    if (!reachable) {
      const listTools = mcp.listTools.bind(mcp)
      const p: Promise<boolean> = Promise.resolve()
        .then(() => listTools(SERVER))
        .then(
          () => true,
          () => false
        )
      reachable = p
      void p.then((ok) => {
        if (!ok && reachable === p) reachable = null
      })
    }
    return reachable
  }
  // The installed app window has the capability but no browser: those codes, and any refusal, mean it cannot be used here.
  const UNAVAILABLE = new Set(['server_not_connected', 'blocked_by_policy', 'not_granted'])
  const call = async (tool: string, args: Record<string, unknown>) => {
    if (!mcp) throw new Error('browser-unavailable')
    try {
      return await mcp.callTool(SERVER, tool, args, { cache: false })
    } catch (e) {
      reachable = null
      if (UNAVAILABLE.has(code(e) ?? '')) throw new Error('browser-unavailable')
      throw e
    }
  }
  // Opens a page in the Claude app's browser. Only https links are opened.
  const open = async (url: string) => {
    if (!mcp) throw new Error('browser-unavailable')
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new Error('not-https')
    }
    if (parsed.protocol !== 'https:') throw new Error('not-https')
    await call('navigate', { url })
  }

  return {
    kind: 'artifact',
    ai: {
      available: async () => !!sample,
      async maxPromptBytes() {
        if (!sample) throw new AiError('unavailable', undefined, 'no-sample')
        return (await sample.limits()).maxPromptBytes
      },
      async json(_task, prompt, opts) {
        if (!sample) throw new AiError('unavailable', undefined, 'no-sample')
        try {
          const { maxPromptBytes } = await sample.limits()
          if (bytes(prompt) > maxPromptBytes) throw new AiError('too-long')
          return await sample.json(prompt, { modelTier: opts?.tier ?? 'default', signal: opts?.signal, cache: false })
        } catch (e) {
          throw mapAiError(e)
        }
      },
      async chatAvailable() {
        // No Claude and no one signed in: that is the reason the note gives (#517).
        if (!sample && !uid) throw new AiError('unavailable', undefined, 'signed-out')
        if (!chatSample) return false
        try {
          return !!(await chatSample.limits()).tools
        } catch (e) {
          // A known platform reason, such as not_granted, is passed on for the note; any other failure is just "no".
          const err = mapAiError(e)
          if (err.reason) throw err
          return false
        }
      },
      async chat(req) {
        if (!chatSample) throw new AiError('unavailable', undefined, sample ? 'no-chat' : 'no-sample')
        try {
          return await chatOver(chatSample, req, nextId)
        } catch (e) {
          throw mapAiError(e)
        }
      }
    },
    store: {
      async get<T>(col: string, id: string) {
        const d = await collection(col).doc(docId(id)).get()
        return d.exists ? (d.data() as T) : null
      },
      async put<T>(col: string, id: string, doc: T) {
        await collection(col)
          .doc(docId(id))
          .set(JSON.parse(JSON.stringify(doc)))
      },
      async remove(col, id) {
        await collection(col).doc(docId(id)).delete()
      },
      async list<T>(col: string) {
        const c = collection(col)
        const snap = await (typeof c.limit === 'function' ? c.limit(LIST_LIMIT) : c).get()
        if (snap.docs.length >= LIST_LIMIT) markListFull(col)
        return snap.docs.map((d) => d.data()).filter(Boolean) as T[]
      }
    },
    browser: {
      available: probe,
      async readPage(url) {
        await open(url)
        const res = await call('get_page_text', {})
        return { url, text: textOf(res) }
      },
      async readTree(url) {
        await open(url)
        const res = await call('read_page', { filter: 'all', max_chars: 400000 })
        return textOf(res)
      }
    },
    files: {
      async save(filename, data) {
        if (!downloads) return false
        try {
          await downloads.save({ filename, data })
          return true
        } catch {
          return false
        }
      }
    },
    install: {
      async state() {
        if (!desktop?.install) return 'unavailable'
        try {
          const s = await desktop.install.state()
          return s === 'available' || s === 'installed' ? s : 'unavailable'
        } catch {
          return 'unavailable'
        }
      },
      async request() {
        if (desktop?.install) await desktop.install.request().catch(() => undefined)
      }
    },
    // Only the installed window has `notification`; elsewhere `desktop` holds `install` alone, or is null (#540).
    notifications: {
      async available() {
        return !!desktop?.notification && !!desktop.permissions
      },
      state: notifyState,
      async ask() {
        if (!desktop?.notification || !desktop.permissions) return 'unavailable'
        const all = await desktop.permissions.request(['notifications']).catch(() => null)
        return asNotify(all?.notifications)
      },
      async show(body) {
        // Never while it would have to ask: that dialog belongs to a click, not to a briefing arriving.
        if ((await notifyState()) !== 'granted') return false
        try {
          await desktop!.notification!.show({ body: body.slice(0, 300) })
          return true
        } catch {
          return false
        }
      }
    },
    openExternal(url) {
      try {
        if (new URL(url).protocol === 'https:') window.open(url, '_blank', 'noopener,noreferrer')
      } catch {
        /* not a URL */
      }
    }
  }
}
