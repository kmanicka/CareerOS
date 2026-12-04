import { describe, expect, it, vi } from 'vitest'
import { MAX_RESULT_BYTES, nativeTools, type NativeAnswer, type NativeCall } from './nativeTools'

const tool = (name: string) => ({
  name,
  description: `Runs ${name}.`,
  inputSchema: { type: 'object' as const, properties: { id: { type: 'string' } } }
})
const ctx = (signal = new AbortController().signal) => ({ signal })

describe('nativeTools, the spike adapter for sample running page tools (#503)', () => {
  it('offers each tool with its name, description and schema', () => {
    const [t] = nativeTools(
      [tool('getJob')],
      async () => ({ content: '{}' }),
      () => undefined
    )
    expect(t).toMatchObject({ name: 'getJob', description: 'Runs getJob.', inputSchema: tool('getJob').inputSchema })
    expect(typeof t.execute).toBe('function')
  })

  it('gives Claude the handler’s content as the result', async () => {
    const handle = vi.fn(async (): Promise<NativeAnswer> => ({ content: '{"company":"Acme"}' }))
    const [t] = nativeTools([tool('getJob')], handle, () => undefined)
    await expect(t.execute({ id: 'j1' }, ctx())).resolves.toBe('{"company":"Acme"}')
    expect(handle).toHaveBeenCalledWith({ name: 'getJob', input: { id: 'j1' } }, expect.any(AbortSignal))
  })

  it('runs the calls of one round one at a time, in the order Claude made them', async () => {
    const order: string[] = []
    let release!: () => void
    const first = new Promise<void>((r) => (release = r))
    const handle = async (call: NativeCall): Promise<NativeAnswer> => {
      order.push(`start ${call.input.id}`)
      if (call.input.id === 'j1') await first
      order.push(`end ${call.input.id}`)
      return { content: String(call.input.id) }
    }
    const [t] = nativeTools([tool('getJob')], handle, () => undefined)
    const a = t.execute({ id: 'j1' }, ctx())
    const b = t.execute({ id: 'j2' }, ctx())
    await Promise.resolve()
    expect(order).toEqual(['start j1'])
    release()
    expect(await Promise.all([a, b])).toEqual(['j1', 'j2'])
    expect(order).toEqual(['start j1', 'end j1', 'start j2', 'end j2'])
  })

  it('throws an error answer, so Claude reads it as an error and carries on', async () => {
    const [t] = nativeTools(
      [tool('getJob')],
      async () => ({ content: '{"error":"bad-input"}', isError: true }),
      () => {}
    )
    await expect(t.execute({}, ctx())).rejects.toThrow('{"error":"bad-input"}')
  })

  it('a failed call does not stop the next one', async () => {
    let n = 0
    const handle = async (): Promise<NativeAnswer> => (++n === 1 ? { content: 'no', isError: true } : { content: 'ok' })
    const [t] = nativeTools([tool('getJob')], handle, () => undefined)
    const a = t.execute({}, ctx())
    const b = t.execute({}, ctx())
    await expect(a).rejects.toThrow('no')
    await expect(b).resolves.toBe('ok')
  })

  it('stops the whole message on a stop answer, such as a repeated call', async () => {
    const stop = vi.fn()
    const [t] = nativeTools([tool('getJob')], async () => ({ stop: 'repeat' }), stop)
    await expect(t.execute({}, ctx())).rejects.toThrow('stopped')
    expect(stop).toHaveBeenCalledOnce()
  })

  it('refuses a result over the contract’s 32 KB, rather than sending it', async () => {
    const big = 'x'.repeat(MAX_RESULT_BYTES + 1)
    const [t] = nativeTools(
      [tool('readPosting')],
      async () => ({ content: big }),
      () => undefined
    )
    await expect(t.execute({}, ctx())).rejects.toThrow('result-too-large')
  })

  it('runs nothing once the call was stopped', async () => {
    const handle = vi.fn(async (): Promise<NativeAnswer> => ({ content: '{}' }))
    const [t] = nativeTools([tool('getJob')], handle, () => undefined)
    const ctl = new AbortController()
    ctl.abort()
    await expect(t.execute({}, ctx(ctl.signal))).rejects.toThrow('stopped')
    expect(handle).not.toHaveBeenCalled()
  })
})
