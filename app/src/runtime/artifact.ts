import { LIST_LIMIT, markListFull } from './limits'
import { AiError, type Runtime } from './types'

type Claude = { use(name: string): Promise<any> }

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
export function docId(id: string): string {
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
      return new AiError('declined')
    case 'sampling_disabled':
    case 'not_declared':
    case 'capability_disabled':
    case 'capability_removed':
      return new AiError('unavailable')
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

function textOf(res: any): string {
  const t = ((res && res.content) || [])
    .filter((b: any) => b && b.type === 'text')
    .map((b: any) => b.text)
    .join('\n')
  if (t) return t
  const p = res && res.payload
  return typeof p === 'string' ? p : p == null ? '' : JSON.stringify(p)
}

export async function artifactRuntime(claude: Claude): Promise<Runtime> {
  const use = (name: string) => claude.use(name).catch(() => null)
  const [sample, db, user, desktop, downloads, mcp] = await Promise.all(
    ['sample', 'db', 'user', 'desktop', 'downloads', 'mcp'].map(use)
  )
  const uid: string | null = user ? await Promise.resolve(user.id()).catch(() => null) : null

  const collection = (col: string) => {
    if (!db || !uid) throw new Error('store-unavailable')
    return db.collection(`data/users/${uid}/careeros/${col}`)
  }
  const SERVER = 'host:claude_browser'
  // Whether the browser server answers here. Asked once and remembered; asked again after a read fails.
  let reachable: Promise<boolean> | null = null
  const probe = (): Promise<boolean> => {
    if (!mcp) return Promise.resolve(false)
    if (typeof mcp.listTools !== 'function') return Promise.resolve(true)
    if (!reachable) {
      const p: Promise<boolean> = Promise.resolve()
        .then(() => mcp.listTools(SERVER))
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
        if (!sample) throw new AiError('unavailable')
        return (await sample.limits()).maxPromptBytes
      },
      async json(_task, prompt, opts) {
        if (!sample) throw new AiError('unavailable')
        try {
          const { maxPromptBytes } = await sample.limits()
          if (new TextEncoder().encode(prompt).length > maxPromptBytes) throw new AiError('too-long')
          return await sample.json(prompt, { modelTier: opts?.tier ?? 'default', signal: opts?.signal, cache: false })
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
        return snap.docs.map((d: any) => d.data()).filter(Boolean) as T[]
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
    openExternal(url) {
      try {
        if (new URL(url).protocol === 'https:') window.open(url, '_blank', 'noopener,noreferrer')
      } catch {
        /* not a URL */
      }
    }
  }
}
