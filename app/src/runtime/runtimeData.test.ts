import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiMessage, aiNotice } from '../ai/errors'
import { byteLength, fitsPrompt, MAX_SOURCE_BYTES } from '../ai/size'
import { addSourceAndRead } from '../ai/tasks/readResume'
import { createRepo } from '../model/repo'
import type { FitRead, ResumeDoc, Source } from '../model/types'
import { artifactRuntime } from './artifact'
import { listFull, onListFull, resetListFull } from './limits'
import { localRuntime } from './local'

type Caps = Record<string, unknown>
const fake = (caps: Caps) => ({ use: async (n: string) => (n in caps ? caps[n] : null) })
const sampleThrowing = (code: string) => ({
  limits: async () => ({ maxPromptBytes: 1000 }),
  json: async () => {
    throw { code, message: code }
  }
})

describe('Claude errors that can never work here are "unavailable"; a cancel is silent (review A, finding 8)', () => {
  it.each(['sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'])(
    '%s is unavailable',
    async (code) => {
      const rt = await artifactRuntime(fake({ sample: sampleThrowing(code) }))
      await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: 'unavailable' })
    }
  )
  it('cancelled maps to cancelled, which shows no notice', async () => {
    const rt = await artifactRuntime(fake({ sample: sampleThrowing('cancelled') }))
    await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: 'cancelled' })
    expect(aiNotice('cancelled')).toBeNull()
    expect(aiNotice('failed')).toBe(aiMessage('failed'))
  })
  it('keeps the others', async () => {
    for (const [code, want] of [
      ['not_granted', 'declined'],
      ['rate_limited', 'rate-limited'],
      ['prompt_too_large', 'too-long'],
      ['session_expired', 'failed']
    ]) {
      const rt = await artifactRuntime(fake({ sample: sampleThrowing(code) }))
      await expect(rt.ai.json('t', 'p')).rejects.toMatchObject({ code: want })
    }
  })
})

describe('the browser is available only when its server is connected (review A, finding 6)', () => {
  const mcpWith = (
    listTools: () => Promise<unknown>,
    callTool: (s: string, t: string) => Promise<unknown> = async () => ({ content: [{ type: 'text', text: 'body' }] })
  ) => ({ listTools: vi.fn(listTools), callTool: vi.fn(callTool) })

  it('says false with no mcp, or when the probe fails, and true when it lists tools', async () => {
    expect(await (await artifactRuntime(fake({}))).browser.available()).toBe(false)
    const down = mcpWith(async () => {
      throw { code: 'server_not_connected' }
    })
    expect(await (await artifactRuntime(fake({ mcp: down }))).browser.available()).toBe(false)
    const up = mcpWith(async () => [{ name: 'navigate' }])
    const rt = await artifactRuntime(fake({ mcp: up }))
    expect(await rt.browser.available()).toBe(true)
    expect(await rt.browser.available()).toBe(true)
    expect(up.listTools).toHaveBeenCalledTimes(1)
    expect(up.listTools).toHaveBeenCalledWith('host:claude_browser')
  })

  it.each(['server_not_connected', 'blocked_by_policy', 'not_granted'])(
    'maps %s from a read to browser-unavailable and probes again afterwards',
    async (code) => {
      const mcp = mcpWith(
        async () => [],
        async () => {
          throw { code, message: 'This surface does not show the browser' }
        }
      )
      const rt = await artifactRuntime(fake({ mcp }))
      expect(await rt.browser.available()).toBe(true)
      await expect(rt.browser.readPage('https://x.test/')).rejects.toThrow('browser-unavailable')
      await expect(rt.browser.readTree('https://x.test/')).rejects.toThrow('browser-unavailable')
      await rt.browser.available()
      expect(mcp.listTools).toHaveBeenCalledTimes(2)
    }
  )
})

describe('size is measured in bytes, before anything is saved (review A, finding 12)', () => {
  it('measures UTF-8 bytes', () => {
    expect(byteLength('abc')).toBe(3)
    expect(byteLength('é')).toBe(2)
    expect(byteLength('Łódź')).toBe(7)
  })
  it('fitsPrompt compares bytes with the limit', async () => {
    const rt = localRuntime({})
    expect(await fitsPrompt(rt, 'a'.repeat(200_000))).toBe(true)
    expect(await fitsPrompt(rt, 'é'.repeat(100_001))).toBe(false)
  })
  it('refuses a source over 200,000 bytes as too long and saves nothing', async () => {
    const rt = localRuntime({ ai: { readResume: { records: [] } } })
    const repo = createRepo(rt.store)
    const text = 'Grew revenue ' + 'é'.repeat(100_000)
    expect(text.length).toBeLessThan(200_000)
    expect(byteLength(text)).toBeGreaterThan(MAX_SOURCE_BYTES)
    const source: Source = { id: 'src_big', kind: 'resume', name: 'big', text, addedAt: 'x' }
    await expect(addSourceAndRead(repo, rt, source)).rejects.toMatchObject({ code: 'too-long' })
    expect(await repo.sources.get('src_big')).toBeNull()
  })
})

describe('lists ask for at most 1,000 and say when they hit it (review A, finding 13)', () => {
  afterEach(() => resetListFull())
  const dbWith = (n: number) => {
    const limits: number[] = []
    const docs = Array.from({ length: n }, (_, i) => ({ data: () => ({ id: `d${i}` }) }))
    const col = {
      limit: (k: number) => {
        limits.push(k)
        return { get: async () => ({ docs: docs.slice(0, k) }) }
      },
      get: async () => ({ docs }),
      doc: () => ({})
    }
    return { db: { collection: () => col }, limits }
  }
  it('passes limit(1000) and is quiet under it', async () => {
    const { db, limits } = dbWith(3)
    const rt = await artifactRuntime(fake({ db, user: { id: async () => 'u' } }))
    expect(await rt.store.list('records')).toHaveLength(3)
    expect(limits).toEqual([1000])
    expect(listFull()).toBe(false)
  })
  it('warns once and tells the screens when exactly 1,000 come back', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const heard = vi.fn()
    const off = onListFull(heard)
    const { db } = dbWith(1000)
    const rt = await artifactRuntime(fake({ db, user: { id: async () => 'u' } }))
    await rt.store.list('records')
    await rt.store.list('records')
    expect(listFull()).toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(heard).toHaveBeenCalledTimes(1)
    off()
    warn.mockRestore()
  })
})

describe('only the latest five fit reads and resumes are kept for each job', () => {
  it('prunes older versions of the same job only', async () => {
    const rt = localRuntime({})
    const repo = createRepo(rt.store)
    const at = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString()
    for (let i = 0; i < 7; i++) {
      await repo.fitReads.put({
        id: `f${i}`,
        targetId: 't1',
        createdAt: at(i),
        items: [],
        gaps: [],
        verdict: 'apply',
        reason: ''
      } as FitRead)
      await repo.resumes.put({ id: `r${i}`, targetId: 't1', createdAt: at(i), lines: [] } as ResumeDoc)
    }
    await repo.fitReads.put({
      id: 'other',
      targetId: 't2',
      createdAt: at(0),
      items: [],
      gaps: [],
      verdict: 'apply',
      reason: ''
    } as FitRead)
    await repo.pruneVersions('t1')
    expect((await repo.fitReads.all()).map((f) => f.id).sort()).toEqual(['f2', 'f3', 'f4', 'f5', 'f6', 'other'])
    expect((await repo.resumes.all()).map((r) => r.id).sort()).toEqual(['r2', 'r3', 'r4', 'r5', 'r6'])
  })
})
