import { describe, expect, it, vi } from 'vitest'
import { createStore } from 'zustand'
import { AiError, type AiErrorCode } from '../runtime/types'
import { asyncSlice, runClaude, runSave, withLoad, type AsyncSlice, type ClaudeCtx } from './async'

interface S extends AsyncSlice {
  loadError: boolean
  extra: number
}

class KnownError extends Error {}

/** A store whose every change is recorded, so the order of the flags can be checked. */
function setup(refresh: () => Promise<void> = async () => {}) {
  const store = createStore<S>()((set) => ({ ...asyncSlice(set), loadError: false, extra: 0 }))
  const changes: Partial<S>[] = []
  const set = (p: Partial<S>) => {
    changes.push(p)
    store.setState(p)
  }
  const ctx: ClaudeCtx<S> = {
    set,
    refresh: async () => {
      await refresh()
      set({ loaded: true })
    },
    saveFailed: 'Not saved.',
    aiNotice: (code: AiErrorCode) => (code === 'cancelled' ? null : `AI: ${code}`)
  }
  return { store, changes, ctx }
}

describe('asyncSlice', () => {
  it('starts empty and dismissSaveError clears the save error', () => {
    const { store } = setup()
    expect(store.getState()).toMatchObject({ loaded: false, busy: false, notice: null, saveError: null })
    store.setState({ saveError: 'x' })
    store.getState().dismissSaveError()
    expect(store.getState().saveError).toBeNull()
  })
})

describe('withLoad', () => {
  it('reads, and sets loadError when the read fails', async () => {
    const ok = setup()
    await withLoad(ok.ctx)()
    expect(ok.store.getState()).toMatchObject({ loaded: true, loadError: false })

    const bad = setup(async () => {
      throw new Error('down')
    })
    await withLoad(bad.ctx)()
    expect(bad.store.getState()).toMatchObject({ loaded: false, loadError: true })
  })
})

describe('runSave', () => {
  it('sets busy, clears the save error, reads again, then clears busy', async () => {
    const { store, changes, ctx } = setup()
    store.setState({ saveError: 'old' })
    const fn = vi.fn(async () => {
      expect(store.getState().busy).toBe(true)
    })
    expect(await runSave(ctx, fn, { start: { extra: 1 }, end: { extra: 2 } })).toBe(true)
    expect(fn).toHaveBeenCalledOnce()
    expect(changes).toEqual([{ extra: 1, busy: true }, { saveError: null }, { loaded: true }, { extra: 2, busy: false }])
  })

  it('says a failed write, and still reads again and clears busy', async () => {
    const { store, changes, ctx } = setup()
    const ok = await runSave(ctx, async () => {
      throw new Error('disk')
    })
    expect(ok).toBe(false)
    expect(store.getState()).toMatchObject({ saveError: 'Not saved.', busy: false, loaded: true })
    expect(changes.at(-1)).toEqual({ busy: false })
  })

  it('leaves an error the store handles to the store', async () => {
    const { store, ctx } = setup()
    const handle = vi.fn(() => true)
    expect(
      await runSave(
        ctx,
        async () => {
          throw new KnownError('k')
        },
        { handle }
      )
    ).toBe(false)
    expect(handle).toHaveBeenCalledWith(expect.any(KnownError))
    expect(store.getState().saveError).toBeNull()
  })

  it('sets nothing more when the action stops by returning false', async () => {
    const { store, ctx } = setup()
    store.setState({ saveError: 'old' })
    expect(await runSave(ctx, async () => false)).toBe(false)
    expect(store.getState()).toMatchObject({ saveError: 'old', busy: false, loaded: true })
  })

  it('clears busy when reading again fails', async () => {
    const { store, ctx } = setup(async () => {
      throw new Error('down')
    })
    expect(await runSave(ctx, async () => {})).toBe(true)
    expect(store.getState()).toMatchObject({ busy: false, saveError: null })
  })
})

describe('runClaude', () => {
  it('clears the notice when it starts', async () => {
    const { store, changes, ctx } = setup()
    store.setState({ notice: 'old' })
    expect(await runClaude(ctx, async () => {})).toBe(true)
    expect(changes[0]).toEqual({ notice: null, busy: true })
    expect(store.getState().notice).toBeNull()
  })

  it("turns Claude's errors into the notice, and a cancel into no notice", async () => {
    const { store, ctx } = setup()
    await runClaude(ctx, async () => {
      throw new AiError('rate-limited')
    })
    expect(store.getState()).toMatchObject({ notice: 'AI: rate-limited', saveError: null, busy: false })
    await runClaude(ctx, async () => {
      throw new AiError('cancelled')
    })
    expect(store.getState().notice).toBeNull()
  })

  it('shows a known error by its message and any other as a failed save', async () => {
    const { store, ctx } = setup()
    await runClaude(
      ctx,
      async () => {
        throw new KnownError('No profile yet.')
      },
      [KnownError]
    )
    expect(store.getState()).toMatchObject({ notice: 'No profile yet.', saveError: null })
    await runClaude(
      ctx,
      async () => {
        throw new Error('disk')
      },
      [KnownError]
    )
    expect(store.getState()).toMatchObject({ notice: null, saveError: 'Not saved.' })
  })
})
