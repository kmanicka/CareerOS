import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { localRuntime } from '../runtime/local'
import { AiError } from './errors'
import { aiMessage } from './errors'
import { runTask, type Task } from './task'

const task: Task<string, { n: number }> = {
  name: 't',
  tier: 'quick',
  prompt: (i) => `do ${i}`,
  schema: z.object({ n: z.number() })
}

describe('runTask', () => {
  it('returns a valid answer and passes the prompt, tier and signal', async () => {
    const fn = vi.fn(() => ({ n: 1 }))
    const rt = localRuntime({ ai: { t: fn } })
    const spy = vi.spyOn(rt.ai, 'json')
    const ac = new AbortController()
    await expect(runTask(rt, task, 'x', ac.signal)).resolves.toEqual({ n: 1 })
    expect(spy).toHaveBeenCalledWith('t', 'do x', { tier: 'quick', signal: ac.signal })
  })
  it('retries once after a bad shape', async () => {
    let calls = 0
    const rt = localRuntime({ ai: { t: () => (++calls === 1 ? { n: 'x' } : { n: 2 }) } })
    await expect(runTask(rt, task, 'x')).resolves.toEqual({ n: 2 })
    expect(calls).toBe(2)
  })
  it('fails after two bad shapes', async () => {
    let calls = 0
    const rt = localRuntime({ ai: { t: () => (calls++, 'nope') } })
    await expect(runTask(rt, task, 'x')).rejects.toMatchObject({ name: 'AiError', code: 'failed' })
    expect(calls).toBe(2)
  })
  it('rethrows other AiErrors without a retry', async () => {
    const rt = localRuntime({ ai: { t: new AiError('declined') } })
    const spy = vi.spyOn(rt.ai, 'json')
    await expect(runTask(rt, task, 'x')).rejects.toMatchObject({ code: 'declined' })
    expect(spy).toHaveBeenCalledTimes(1)
  })
  it('applies check to a valid answer only', async () => {
    const check = vi.fn((o: { n: number }) => ({ n: o.n * 10 }))
    const rt = localRuntime({ ai: { t: { n: 3 } } })
    await expect(runTask(rt, { ...task, check }, 'x')).resolves.toEqual({ n: 30 })
    const bad = localRuntime({ ai: { t: 'nope' } })
    await expect(runTask(bad, { ...task, check }, 'x')).rejects.toBeInstanceOf(AiError)
    expect(check).toHaveBeenCalledTimes(1)
  })
  it('lets an error thrown by check pass through', async () => {
    const rt = localRuntime({ ai: { t: { n: 3 } } })
    const boom = new AiError('failed', 'bad')
    await expect(
      runTask(
        rt,
        {
          ...task,
          check: () => {
            throw boom
          }
        },
        'x'
      )
    ).rejects.toBe(boom)
  })
})

describe('aiMessage', () => {
  it('has the exact messages', () => {
    expect(aiMessage('unavailable')).toBe("Claude isn't available in this view. You can still do this by hand.")
    expect(aiMessage('declined')).toBe('Claude is turned off for this page. You can still do this by hand.')
    expect(aiMessage('rate-limited')).toBe('Claude is busy. Try again in a minute.')
    expect(aiMessage('too-long')).toBe("That's too long to read in one go. Paste a shorter section.")
    expect(aiMessage('failed')).toBe("That didn't work. Try again, or do this by hand.")
  })
})
