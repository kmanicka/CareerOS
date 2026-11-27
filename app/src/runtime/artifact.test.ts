import { expect, test } from 'vitest'
import { artifactRuntime } from './artifact'

type Caps = Record<string, unknown>
const fake = (caps: Caps) => ({ use: async (n: string) => (n in caps ? caps[n] : null) })

function fakeDb() {
  const paths: string[] = []
  const docs = new Map<string, unknown>()
  const db = {
    collection(path: string) {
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
          return {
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
  await expect(none.ai.json('t', 'p')).rejects.toMatchObject({ code: 'unavailable' })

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
