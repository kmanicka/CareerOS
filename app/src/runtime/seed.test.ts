import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type G = { __CAREEROS_SEED__?: unknown; claude?: unknown }
const g = globalThis as G
beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  delete g.__CAREEROS_SEED__
  delete g.claude
})

it('passes a seed defined before boot to the local runtime, with { __error } standing for an AiError', async () => {
  g.__CAREEROS_SEED__ = {
    ai: {
      readResume: { records: [] },
      assessFit: { __error: 'unavailable' },
      writeResume: { __error: 'rate-limited' }
    },
    pages: { 'https://a.test/': 'hi' }
  }
  const { getRuntime, AiError } = await import('./index')
  const rt = await getRuntime()
  expect(rt.kind).toBe('local')
  expect(await rt.ai.json('readResume', '')).toEqual({ records: [] })
  await expect(rt.ai.json('assessFit', '')).rejects.toBeInstanceOf(AiError)
  await expect(rt.ai.json('writeResume', '')).rejects.toMatchObject({ code: 'rate-limited' })
  expect(await rt.browser.available()).toBe(true)
})

it('is inert when the Claude host is present', async () => {
  g.__CAREEROS_SEED__ = { ai: { readResume: { records: [] } } }
  g.claude = { use: async () => null }
  const { getRuntime } = await import('./index')
  const rt = await getRuntime()
  expect(rt.kind).toBe('artifact')
})

it('tries again after a failed start instead of remembering the failure', async () => {
  g.claude = { use: async () => null }
  const artifactRuntime = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ kind: 'artifact' })
  vi.doMock('./artifact', () => ({ artifactRuntime }))
  const { getRuntime } = await import('./index')
  await expect(getRuntime()).rejects.toThrow('down')
  expect(await getRuntime()).toEqual({ kind: 'artifact' })
  vi.doUnmock('./artifact')
})
