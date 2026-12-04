import { afterEach, describe, expect, it, test, vi } from 'vitest'
import { artifactRuntime } from './artifact'
import { listFull, LIST_LIMIT, resetListFull } from './limits'
import type {
  Capabilities,
  ChatSample,
  Claude,
  CollectionRef,
  DbCap,
  DocRef,
  McpCap,
  SampleCall,
  SampleCap
} from './platform'

type Caps = Partial<Record<keyof Capabilities, unknown>>
const fake = (caps: Caps): Claude => ({ use: async (n: string) => (n in caps ? caps[n as keyof Capabilities] : null) })

function fakeDb() {
  const paths: string[] = []
  const docs = new Map<string, unknown>()
  const db: DbCap = {
    collection(path: string): CollectionRef {
      return {
        doc(id: string) {
          if (
            !/^[A-Za-z0-9_\-.~:@+]+$/.test(id) ||
            id === '.' ||
            id === '..' ||
            new TextEncoder().encode(id).length > 200
          ) {
            throw new TypeError(`bad segment: ${id}`)
          }
          const full = `${path}/${id}`
          const ref: DocRef = {
            async set(d: unknown) {
              paths.push(full)
              docs.set(full, d)
            },
            async get() {
              return { exists: docs.has(full), data: () => docs.get(full) }
            },
            async delete() {
              docs.delete(full)
            }
          }
          return ref
        },
        async get() {
          return { docs: [...docs].filter(([k]) => k.startsWith(path + '/')).map(([, v]) => ({ data: () => v })) }
        }
      }
    }
  }
  return { db, paths }
}

test('artifact adapter maps a null sample to unavailable and not_granted to declined', async () => {
  const none = await artifactRuntime(fake({}))
  expect(await none.ai.available()).toBe(false)
  await expect(none.ai.json('t', 'p')).rejects.toMatchObject({ code: 'unavailable', reason: 'no-sample' })
  await expect(none.ai.chat({ messages: [] } as never)).rejects.toMatchObject({
    code: 'unavailable',
    reason: 'no-sample'
  })

  const sample = {
    limits: async () => ({ maxPromptBytes: 1000 }),
    json: async () => {
      throw { code: 'not_granted', message: 'no' }
    }
  }
  const rt = await artifactRuntime(fake({ sample }))
  await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: 'declined' })
  sample.json = async () => {
    throw { code: 'rate_limited', message: 'slow' }
  }
  await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: 'rate-limited' })
  sample.json = async () => {
    throw new Error('boom')
  }
  await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: 'failed' })
})

test('artifact adapter passes tier and returns sample json', async () => {
  const calls: unknown[][] = []
  const sample = {
    limits: async () => ({ maxPromptBytes: 1000 }),
    json: async (...a: unknown[]) => {
      calls.push(a)
      return { ok: 1 }
    }
  }
  const rt = await artifactRuntime(fake({ sample }))
  expect(await rt.ai.json('t', 'hello', { tier: 'quick' })).toEqual({ ok: 1 })
  expect(calls[0][0]).toBe('hello')
  expect(calls[0][1]).toMatchObject({ modelTier: 'quick', cache: false })
})

test('artifact adapter rejects too-long before calling sample', async () => {
  let called = false
  const sample = {
    limits: async () => ({ maxPromptBytes: 100 }),
    json: async () => {
      called = true
      return {}
    }
  }
  const rt = await artifactRuntime(fake({ sample }))
  await expect(rt.ai.json('t', 'x'.repeat(200))).rejects.toMatchObject({ code: 'too-long' })
  expect(called).toBe(false)
})

test('artifact store writes under the private per-person path', async () => {
  const { db, paths } = fakeDb()
  const rt = await artifactRuntime(fake({ db, user: { id: async () => 'u1' } }))
  await rt.store.put('targets', 'a/b', { id: 'a/b' })
  expect(paths).toEqual(['data/users/u1/careeros/targets/a~2Fb'])
  expect(await rt.store.get('targets', 'a/b')).toEqual({ id: 'a/b' })
  expect(await rt.store.list('targets')).toEqual([{ id: 'a/b' }])
  await rt.store.remove('targets', 'a/b')
  expect(await rt.store.get('targets', 'a/b')).toBeNull()
})

test('artifact browser navigates then reads text, https only', async () => {
  const calls: string[] = []
  const mcp = {
    callTool: async (server: string, tool: string) => {
      calls.push(`${server}:${tool}`)
      return { content: [{ type: 'text', text: 'page body' }] }
    }
  }
  const rt = await artifactRuntime(fake({ mcp }))
  expect(await rt.browser.readPage('https://x.test/')).toEqual({ url: 'https://x.test/', text: 'page body' })
  expect(calls).toEqual(['host:claude_browser:navigate', 'host:claude_browser:get_page_text'])
  await expect(rt.browser.readPage('http://x.test/')).rejects.toThrow('not-https')
  const none = await artifactRuntime(fake({}))
  await expect(none.browser.readPage('https://x.test/')).rejects.toThrow('browser-unavailable')
})

test('artifact browser reads the accessibility tree with navigate then read_page, https only', async () => {
  const calls: string[] = []
  const mcp = {
    callTool: async (server: string, tool: string) => {
      calls.push(`${server}:${tool}`)
      return { content: [{ type: 'text', text: 'link [ref_1] href="https://x.test/"' }] }
    }
  }
  const rt = await artifactRuntime(fake({ mcp }))
  expect(await rt.browser.readTree('https://x.test/')).toBe('link [ref_1] href="https://x.test/"')
  expect(calls).toEqual(['host:claude_browser:navigate', 'host:claude_browser:read_page'])
  await expect(rt.browser.readTree('http://x.test/')).rejects.toThrow('not-https')
  await expect(rt.browser.readTree('javascript:alert(1)')).rejects.toThrow('not-https')
  expect(calls).toHaveLength(2)
  const none = await artifactRuntime(fake({}))
  await expect(none.browser.readTree('https://x.test/')).rejects.toThrow('browser-unavailable')
})

test('artifact files.save and install.state map absence and errors', async () => {
  const none = await artifactRuntime(fake({}))
  expect(await none.files.save('a.txt', 'x')).toBe(false)
  expect(await none.install.state()).toBe('unavailable')
  const rt = await artifactRuntime(
    fake({
      downloads: {
        save: async () => {
          throw { code: 'declined' }
        }
      },
      desktop: { install: { state: async () => 'weird', request: async () => 'installed' } }
    })
  )
  expect(await rt.files.save('a.txt', 'x')).toBe(false)
  expect(await rt.install.state()).toBe('unavailable')
  const ok = await artifactRuntime(
    fake({
      downloads: { save: async () => ({ status: 'saved' }) },
      desktop: { install: { state: async () => 'available' } }
    })
  )
  expect(await ok.files.save('a.txt', 'x')).toBe(true)
  expect(await ok.install.state()).toBe('available')
})

test('doc ids are always valid, distinct segments', async () => {
  const { db, paths } = fakeDb()
  const rt = await artifactRuntime(fake({ db, user: { id: async () => 'u1' } }))
  const ids = [
    'Acme (UK)',
    "it's",
    '.',
    '..',
    'a/',
    'a~2F',
    '',
    '!*',
    'é',
    'x'.repeat(250) + 'A'.repeat(50),
    'x'.repeat(250) + 'B'.repeat(50)
  ]
  for (const id of ids) await rt.store.put('t', id, { id })
  expect(new Set(paths).size).toBe(ids.length)
  for (const id of ids) expect(await rt.store.get('t', id)).toEqual({ id })
  for (const id of ids) await rt.store.remove('t', id)
  expect(await rt.store.list('t')).toEqual([])
})

// One block per capability artifactRuntime asks for. Each names the platform calls it relies on (src/runtime/platform.ts),
// at the version pinned in contract.json. A platform change that breaks one of these calls should fail here first.

describe('contract: sample', () => {
  // Relies on: sample.limits() -> { maxPromptBytes }, sample.json(prompt, { modelTier, signal, cache: false }),
  // and the error codes not_granted, sampling_disabled, not_declared, capability_disabled, capability_removed,
  // cancelled, rate_limited and prompt_too_large.
  const sampleWith = (json: SampleCap['json'], maxPromptBytes = 1000): SampleCap => ({
    limits: async () => ({ maxPromptBytes }),
    json
  })

  it('reads maxPromptBytes from sample.limits(), and is unavailable without sample', async () => {
    const limits = vi.fn(async () => ({ maxPromptBytes: 4321 }))
    const rt = await artifactRuntime(fake({ sample: { limits, json: async () => ({}) } satisfies SampleCap }))
    expect(await rt.ai.maxPromptBytes()).toBe(4321)
    expect(limits).toHaveBeenCalledTimes(1)
    const none = await artifactRuntime(fake({}))
    await expect(none.ai.maxPromptBytes()).rejects.toMatchObject({ code: 'unavailable' })
  })

  it('maps each platform error code to an app code', async () => {
    const cases: [string, string][] = [
      ['not_granted', 'declined'],
      ['sampling_disabled', 'unavailable'],
      ['not_declared', 'unavailable'],
      ['capability_disabled', 'unavailable'],
      ['capability_removed', 'unavailable'],
      ['cancelled', 'cancelled'],
      ['rate_limited', 'rate-limited'],
      ['prompt_too_large', 'too-long'],
      ['something_new', 'failed']
    ]
    for (const [platform, app] of cases) {
      const rt = await artifactRuntime(
        fake({
          sample: sampleWith(async () => {
            throw { code: platform }
          })
        })
      )
      await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: app })
    }
  })

  it('keeps the platform code as the reason for unavailable and declined (#486)', async () => {
    for (const platform of [
      'not_granted',
      'sampling_disabled',
      'not_declared',
      'capability_disabled',
      'capability_removed'
    ]) {
      const rt = await artifactRuntime(
        fake({
          sample: sampleWith(async () => {
            throw { code: platform }
          })
        })
      )
      await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ reason: platform })
    }
  })

  it('measures the prompt in UTF-8 bytes and passes the signal', async () => {
    const json = vi.fn(async () => ({ ok: true }))
    const rt = await artifactRuntime(fake({ sample: sampleWith(json, 4) }))
    await expect(rt.ai.json('t', 'éé!')).rejects.toMatchObject({ code: 'too-long' }) // 5 bytes, 3 characters
    const signal = new AbortController().signal
    expect(await rt.ai.json('t', 'éé', { signal })).toEqual({ ok: true })
    expect(json).toHaveBeenCalledWith('éé', { modelTier: 'default', signal, cache: false })
  })
})

describe('contract: sample chat', () => {
  // Relies on (sample.d.ts, contract 0.2.99): sample(turns, { modelTier, signal, cache: false, onText, tools }) ->
  // { text, truncated }; onText({ text, delta }) in order; tools run through execute(input, { signal }); an abort rejects
  // { code: 'cancelled', text? } with what had streamed; limits().tools is present only where tools can run.
  type Opts = Parameters<SampleCall>[1]
  type Script = (turns: Parameters<SampleCall>[0], opts: Opts) => Promise<{ text: string; truncated: boolean }>
  const chatSample = (
    script: Script,
    limits: Awaited<ReturnType<SampleCap['limits']>> = { maxPromptBytes: 1000, tools: { maxCount: 16 } }
  ) => {
    const call = vi.fn(script)
    const sample: ChatSample = Object.assign(call, { limits: async () => limits, json: async () => ({}) })
    return { sample, call }
  }
  const user = (content: string) => ({ role: 'user' as const, content })
  const reply = (text: string) => async () => ({ text, truncated: false })
  // Streams the pieces, then waits for the signal and rejects as the platform does.
  const streamThenWait: (pieces: string[]) => Script = (pieces) => (_t, opts) =>
    new Promise((resolve, reject) => {
      let text = ''
      for (const delta of pieces) opts.onText?.({ text: (text += delta), delta })
      opts.signal?.addEventListener('abort', () => reject({ code: 'cancelled', message: 'stopped', text }))
      void resolve
    })

  it('sends the system turn first, then the messages, with tools and cache: false, tier default', async () => {
    const { sample, call } = chatSample(reply('hi'))
    const rt = await artifactRuntime(fake({ sample }))
    const tool = { name: 'getJob', description: 'Gets the job.', inputSchema: { type: 'object' as const } }
    const res = await rt.ai.chat({
      system: 'Rules.',
      messages: [user('Hello'), { role: 'assistant', content: 'Hi.' }, user('Help')],
      tools: [tool]
    })
    expect(res).toEqual({ text: 'hi', toolCalls: [], stop: 'end' })
    const [turns, opts] = call.mock.calls[0]
    expect(turns).toEqual([user('Rules.'), user('Hello'), { role: 'assistant', content: 'Hi.' }, user('Help')])
    expect(opts).toMatchObject({ modelTier: 'default', cache: false })
    expect(opts.tools?.map((t) => [t.name, t.description, t.inputSchema])).toEqual([
      ['getJob', 'Gets the job.', { type: 'object' }]
    ])
  })

  it('passes the tier, and sends no tools when there are none', async () => {
    const { sample, call } = chatSample(reply('ok'))
    const rt = await artifactRuntime(fake({ sample }))
    await rt.ai.chat({ messages: [user('x')], tier: 'quick', tools: [] })
    expect(call.mock.calls[0][1]).toMatchObject({ modelTier: 'quick' })
    expect(call.mock.calls[0][1]).not.toHaveProperty('tools')
  })

  it('writes tool calls and results into the turn text', async () => {
    const { sample, call } = chatSample(reply('ok'))
    const rt = await artifactRuntime(fake({ sample }))
    await rt.ai.chat({
      messages: [
        user('Fit?'),
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Looking.' },
            { type: 'tool_call', id: 'c1', name: 'getJob', input: { id: 'j1' } }
          ]
        },
        { role: 'user', content: [{ type: 'tool_result', id: 'c1', content: '{"title":"PM"}' }] }
      ]
    })
    expect(call.mock.calls[0][0]).toEqual([
      user('Fit?'),
      { role: 'assistant', content: 'Looking.\n\n[Tool call c1: getJob {"id":"j1"}]' },
      user('[Tool result c1]\n{"title":"PM"}')
    ])
  })

  it('hands each delta to onText in order', async () => {
    const { sample } = chatSample(async (_t, opts) => {
      let text = ''
      for (const delta of ['One. ', 'Two. ', 'Three.']) opts.onText?.({ text: (text += delta), delta })
      return { text, truncated: false }
    })
    const rt = await artifactRuntime(fake({ sample }))
    const deltas: string[] = []
    const res = await rt.ai.chat({ messages: [user('x')], onText: (d) => deltas.push(d) })
    expect(deltas).toEqual(['One. ', 'Two. ', 'Three.'])
    expect(res.text).toBe('One. Two. Three.')
  })

  it('resolves cancelled with the text so far when the signal aborts', async () => {
    const { sample } = chatSample(streamThenWait(['First sentence. ', 'Sec']))
    const rt = await artifactRuntime(fake({ sample }))
    const ctl = new AbortController()
    const done = rt.ai.chat({ messages: [user('x')], signal: ctl.signal })
    await Promise.resolve()
    ctl.abort()
    expect(await done).toEqual({ text: 'First sentence. Sec', toolCalls: [], stop: 'cancelled' })
  })

  it('resolves cancelled with no text when the signal is already aborted', async () => {
    const { sample } = chatSample((_t, opts) =>
      opts.signal?.aborted ? Promise.reject({ code: 'cancelled', message: 'already' }) : reply('no')()
    )
    const rt = await artifactRuntime(fake({ sample }))
    const ctl = new AbortController()
    ctl.abort()
    expect(await rt.ai.chat({ messages: [user('x')], signal: ctl.signal })).toEqual({
      text: '',
      toolCalls: [],
      stop: 'cancelled'
    })
  })

  it('stops at the first tool round and returns its calls', async () => {
    const { sample } = chatSample(
      (_t, opts) =>
        new Promise((_resolve, reject) => {
          opts.onText?.({ text: 'Let me look.', delta: 'Let me look.' })
          const ctx = { signal: opts.signal! }
          const ran = [opts.tools![0].execute({ id: 'j1' }, ctx), opts.tools![0].execute({ id: 'j2' }, ctx)]
          for (const r of ran) void (r as Promise<unknown>).catch(() => undefined)
          opts.signal?.addEventListener('abort', () =>
            reject({ code: 'cancelled', message: 'stopped', text: 'Let me look.' })
          )
        })
    )
    const rt = await artifactRuntime(fake({ sample }))
    const tool = { name: 'getJob', description: 'Gets the job.', inputSchema: { type: 'object' as const } }
    const res = await rt.ai.chat({ messages: [user('x')], tools: [tool] })
    expect(res).toEqual({
      text: 'Let me look.',
      toolCalls: [
        { id: 'call_1', name: 'getJob', input: { id: 'j1' } },
        { id: 'call_2', name: 'getJob', input: { id: 'j2' } }
      ],
      stop: 'tool'
    })
  })

  it('reports truncated', async () => {
    const { sample } = chatSample(async () => ({ text: 'Cut', truncated: true }))
    const rt = await artifactRuntime(fake({ sample }))
    expect(await rt.ai.chat({ messages: [user('x')] })).toEqual({ text: 'Cut', toolCalls: [], stop: 'truncated' })
  })

  it('fails too-long on the whole request in UTF-8 bytes, before sample is called', async () => {
    const { sample, call } = chatSample(reply('no'), { maxPromptBytes: 10, tools: { maxCount: 16 } })
    const rt = await artifactRuntime(fake({ sample }))
    // 6 + 5 bytes: each part fits, the request does not.
    await expect(rt.ai.chat({ system: 'ééé', messages: [user('éé!')] })).rejects.toMatchObject({ code: 'too-long' })
    expect(call).not.toHaveBeenCalled()
    await expect(rt.ai.chat({ messages: [user('éé!')] })).resolves.toMatchObject({ stop: 'end' })
  })

  it('maps platform error codes as json does', async () => {
    const cases: [string, string][] = [
      ['not_granted', 'declined'],
      ['sampling_disabled', 'unavailable'],
      ['not_declared', 'unavailable'],
      ['capability_disabled', 'unavailable'],
      ['capability_removed', 'unavailable'],
      ['tools_unavailable', 'unavailable'],
      ['rate_limited', 'rate-limited'],
      ['prompt_too_large', 'too-long'],
      ['upstream_error', 'failed'],
      ['something_new', 'failed']
    ]
    for (const [platform, app] of cases) {
      const { sample } = chatSample(() => Promise.reject({ code: platform, message: 'x', text: 'part' }))
      const rt = await artifactRuntime(fake({ sample }))
      await expect(rt.ai.chat({ messages: [user('x')] })).rejects.toMatchObject({ code: app })
    }
  })

  it('is unavailable without sample, and chatAvailable needs a callable sample with tools', async () => {
    // No sample and no one signed in: the reason is signed-out (#517).
    const none = await artifactRuntime(fake({}))
    await expect(none.ai.chatAvailable()).rejects.toMatchObject({ code: 'unavailable', reason: 'signed-out' })
    await expect(none.ai.chat({ messages: [user('x')] })).rejects.toMatchObject({ code: 'unavailable' })
    // Signed in, with no sample on this surface: just no chat.
    const noSample = await artifactRuntime(fake({ user: { id: async () => 'u1' } }))
    expect(await noSample.ai.chatAvailable()).toBe(false)

    const jsonOnly = await artifactRuntime(
      fake({
        sample: { limits: async () => ({ maxPromptBytes: 1000, tools: { maxCount: 16 } }), json: async () => ({}) }
      })
    )
    expect(await jsonOnly.ai.chatAvailable()).toBe(false)
    await expect(jsonOnly.ai.chat({ messages: [user('x')] })).rejects.toMatchObject({ code: 'unavailable' })

    const noTools = await artifactRuntime(fake({ sample: chatSample(reply('x'), { maxPromptBytes: 1000 }).sample }))
    expect(await noTools.ai.chatAvailable()).toBe(false)

    const broken = chatSample(reply('x')).sample
    broken.limits = async () => {
      throw { code: 'upstream_error' }
    }
    expect(await (await artifactRuntime(fake({ sample: broken }))).ai.chatAvailable()).toBe(false)

    // A declined permission is passed on with its reason, for the set-replies note (#517).
    const declined = chatSample(reply('x')).sample
    declined.limits = async () => {
      throw { code: 'not_granted' }
    }
    await expect((await artifactRuntime(fake({ sample: declined }))).ai.chatAvailable()).rejects.toMatchObject({
      reason: 'not_granted'
    })

    const full = await artifactRuntime(fake({ sample: chatSample(reply('x')).sample }))
    expect(await full.ai.chatAvailable()).toBe(true)
  })
})

describe('contract: db', () => {
  // Relies on: db.collection(path), collection.doc(id).get() -> { exists, data() }, doc.set(data), doc.delete(),
  // collection.limit(n).get() -> { docs: [{ data() }] } (and collection.get() when limit is missing).
  afterEach(() => resetListFull())

  const user = { id: async () => 'u1' }

  it('reads a missing document as null', async () => {
    const { db } = fakeDb()
    const rt = await artifactRuntime(fake({ db, user }))
    expect(await rt.store.get('targets', 'nope')).toBeNull()
  })

  it('removes a document with doc.delete() at its private path', async () => {
    const deleted: string[] = []
    const db: DbCap = {
      collection: (path) => ({
        doc: (id) => ({
          get: async () => ({ exists: false, data: () => undefined }),
          set: async () => undefined,
          delete: async () => {
            deleted.push(`${path}/${id}`)
          }
        }),
        get: async () => ({ docs: [] })
      })
    }
    const rt = await artifactRuntime(fake({ db, user }))
    await rt.store.remove('targets', 'a b')
    expect(deleted).toEqual(['data/users/u1/careeros/targets/a~20b'])
  })

  it('lists with limit(1000), and marks the list full when 1000 come back', async () => {
    const asked: number[] = []
    const listOf = (n: number): DbCap => ({
      collection: () => ({
        doc: () => {
          throw new Error('not used')
        },
        get: async () => {
          throw new Error('list must use limit()')
        },
        limit: (k) => {
          asked.push(k)
          return { get: async () => ({ docs: Array.from({ length: n }, (_, i) => ({ data: () => ({ i }) })) }) }
        }
      })
    })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const some = await artifactRuntime(fake({ db: listOf(3), user }))
    expect(await some.store.list('targets')).toHaveLength(3)
    expect(listFull()).toBe(false)

    const full = await artifactRuntime(fake({ db: listOf(LIST_LIMIT), user }))
    expect(await full.store.list('targets')).toHaveLength(LIST_LIMIT)
    expect(asked).toEqual([LIST_LIMIT, LIST_LIMIT])
    expect(listFull()).toBe(true)
  })

  it('reads the whole collection when the runtime has no limit()', async () => {
    const { db } = fakeDb()
    const rt = await artifactRuntime(fake({ db, user }))
    await rt.store.put('t', 'a', { id: 'a' })
    expect(await rt.store.list('t')).toEqual([{ id: 'a' }])
  })
})

describe('contract: user', () => {
  // Relies on: user.id() -> the viewer's id (or nothing). Without an id the store cannot be used.
  it('throws store-unavailable when user.id() gives no id, fails or there is no user', async () => {
    const ids: Caps['user'][] = [
      { id: async () => null },
      { id: async () => undefined },
      { id: async () => '' },
      {
        id: async () => {
          throw new Error('no')
        }
      },
      undefined
    ]
    for (const user of ids) {
      const { db } = fakeDb()
      const rt = await artifactRuntime(fake(user ? { db, user } : { db }))
      await expect(rt.store.get('t', 'a')).rejects.toThrow('store-unavailable')
      await expect(rt.store.list('t')).rejects.toThrow('store-unavailable')
    }
  })

  it('accepts an id given without a promise', async () => {
    const { db, paths } = fakeDb()
    const rt = await artifactRuntime(fake({ db, user: { id: () => 'u2' } }))
    await rt.store.put('t', 'a', {})
    expect(paths).toEqual(['data/users/u2/careeros/t/a'])
  })
})

describe('contract: desktop', () => {
  // Relies on: desktop.install.state() -> 'available' | 'installed' | other, desktop.install.request().
  it('passes the request on, and swallows its errors', async () => {
    const request = vi.fn(async () => {
      throw { code: 'declined' }
    })
    const rt = await artifactRuntime(fake({ desktop: { install: { state: async () => 'installed', request } } }))
    expect(await rt.install.state()).toBe('installed')
    await expect(rt.install.request()).resolves.toBeUndefined()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('is unavailable without install, and a failing state() is unavailable', async () => {
    const bare = await artifactRuntime(fake({ desktop: {} }))
    expect(await bare.install.state()).toBe('unavailable')
    await expect(bare.install.request()).resolves.toBeUndefined()
    const failing = await artifactRuntime(
      fake({
        desktop: {
          install: {
            state: async () => {
              throw new Error('x')
            },
            request: async () => undefined
          }
        }
      })
    )
    expect(await failing.install.state()).toBe('unavailable')
  })
})

describe('contract: desktop notifications (#540)', () => {
  // Relies on: in the installed window only, desktop.permissions.state('notifications') and
  // .request(['notifications']) -> 'granted' | 'prompt' | 'denied' | 'unavailable', and desktop.notification.show({ body }).
  const installed = (state: string, show = vi.fn(async () => undefined)) => ({
    desktop: {
      install: { state: async () => 'installed', request: async () => undefined },
      permissions: { state: vi.fn(async () => state), request: vi.fn(async () => ({ notifications: state })) },
      notification: { show }
    }
  })

  it('is unavailable outside the installed window, where desktop holds only install', async () => {
    const rt = await artifactRuntime(
      fake({ desktop: { install: { state: async () => 'available', request: async () => 0 } } })
    )
    expect(await rt.notifications.available()).toBe(false)
    expect(await rt.notifications.state()).toBe('unavailable')
    expect(await rt.notifications.ask()).toBe('unavailable')
    expect(await rt.notifications.show('x')).toBe(false)
    const none = await artifactRuntime(fake({}))
    expect(await none.notifications.available()).toBe(false)
  })

  it('asks for notifications only, and shows plain text of up to 300 characters once granted', async () => {
    const show = vi.fn(async () => undefined)
    const caps = installed('granted', show)
    const rt = await artifactRuntime(fake(caps))
    expect(await rt.notifications.available()).toBe(true)
    expect(await rt.notifications.ask()).toBe('granted')
    expect(caps.desktop.permissions.request).toHaveBeenCalledWith(['notifications'])
    expect(await rt.notifications.show('y'.repeat(400))).toBe(true)
    expect(show).toHaveBeenCalledWith({ body: 'y'.repeat(300) })
  })

  it('never shows while it would have to ask, and a refused or failing call is false', async () => {
    const show = vi.fn(async () => undefined)
    const prompt = await artifactRuntime(fake(installed('prompt', show)))
    expect(await prompt.notifications.show('x')).toBe(false)
    expect(show).not.toHaveBeenCalled()
    const failing = await artifactRuntime(
      fake(
        installed(
          'granted',
          vi.fn(async () => {
            throw new Error('EPERM: no')
          })
        )
      )
    )
    expect(await failing.notifications.show('x')).toBe(false)
    const odd = await artifactRuntime(fake(installed('weird')))
    expect(await odd.notifications.state()).toBe('unavailable')
  })
})

describe('contract: downloads', () => {
  // Relies on: downloads.save({ filename, data }), which rejects when the viewer declines.
  it('passes filename and data, and reports success', async () => {
    const save = vi.fn(async () => ({ status: 'saved' }))
    const rt = await artifactRuntime(fake({ downloads: { save } }))
    const blob = new Blob(['x'])
    expect(await rt.files.save('cv.pdf', blob)).toBe(true)
    expect(save).toHaveBeenCalledWith({ filename: 'cv.pdf', data: blob })
  })
})

describe('contract: mcp', () => {
  // Relies on: mcp.listTools('host:claude_browser') as the probe (optional), and
  // mcp.callTool('host:claude_browser', tool, args, { cache: false }) for navigate, get_page_text and read_page,
  // with the error codes server_not_connected, blocked_by_policy and not_granted.
  const SERVER = 'host:claude_browser'
  const text = (t: string) => ({ content: [{ type: 'text', text: t }] })

  it('probes with listTools once, and asks again after a failed probe', async () => {
    let up = false
    const listTools = vi.fn(async () => {
      if (!up) throw { code: 'server_not_connected' }
      return []
    })
    const mcp: McpCap = { listTools, callTool: async () => text('') }
    const rt = await artifactRuntime(fake({ mcp }))
    expect(await rt.browser.available()).toBe(false)
    expect(listTools).toHaveBeenCalledWith(SERVER)
    up = true
    expect(await rt.browser.available()).toBe(true)
    expect(await rt.browser.available()).toBe(true)
    expect(listTools).toHaveBeenCalledTimes(2)
  })

  it('asks the probe again after a call fails', async () => {
    const listTools = vi.fn(async () => [])
    let fail = true
    const mcp: McpCap = {
      listTools,
      callTool: async () => {
        if (fail) throw new Error('timeout')
        return text('ok')
      }
    }
    const rt = await artifactRuntime(fake({ mcp }))
    expect(await rt.browser.available()).toBe(true)
    await expect(rt.browser.readPage('https://x.test/')).rejects.toThrow('timeout')
    fail = false
    expect(await rt.browser.available()).toBe(true)
    expect(listTools).toHaveBeenCalledTimes(2)
  })

  it('counts as available without listTools, and unavailable without mcp', async () => {
    const rt = await artifactRuntime(fake({ mcp: { callTool: async () => text('') } satisfies McpCap }))
    expect(await rt.browser.available()).toBe(true)
    expect(await (await artifactRuntime(fake({}))).browser.available()).toBe(false)
  })

  it('turns server_not_connected, blocked_by_policy and not_granted into browser-unavailable', async () => {
    for (const c of ['server_not_connected', 'blocked_by_policy', 'not_granted']) {
      const mcp: McpCap = {
        callTool: async () => {
          throw { code: c }
        }
      }
      const rt = await artifactRuntime(fake({ mcp }))
      await expect(rt.browser.readPage('https://x.test/')).rejects.toThrow('browser-unavailable')
    }
  })

  it('passes cache: false and the arguments on every browser call', async () => {
    const calls: unknown[][] = []
    const mcp: McpCap = {
      callTool: async (...a) => {
        calls.push(a)
        return { payload: 'tree' }
      }
    }
    const rt = await artifactRuntime(fake({ mcp }))
    expect(await rt.browser.readTree('https://x.test/a')).toBe('tree')
    expect(calls).toEqual([
      [SERVER, 'navigate', { url: 'https://x.test/a' }, { cache: false }],
      [SERVER, 'read_page', { filter: 'all', max_chars: 400000 }, { cache: false }]
    ])
  })
})
