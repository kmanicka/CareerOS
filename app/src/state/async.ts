import { AiError, type AiErrorCode } from '../runtime/types'

/** The fields every feature store shares: whether it has read, whether an action is running, and what went wrong. */
export interface AsyncSlice<N = string | null> {
  loaded: boolean
  busy: boolean
  notice: N
  saveError: string | null
  dismissSaveError(): void
}

type Set<S> = (partial: Partial<S>) => void

/** What the helpers need from a store. The words come from the store, so this layer holds none. */
export interface Ctx<S> {
  set: Set<S>
  /** Reads everything again; it sets `loaded`. */
  refresh: () => Promise<void>
  /** What `saveError` says when a write fails. */
  saveFailed: string
}

/** For `runClaude`: turns an `AiError` code into words, or null when there is nothing to say. */
export interface ClaudeCtx<S> extends Ctx<S> {
  aiNotice: (code: AiErrorCode) => string | null
}

/** The starting values of the shared fields. */
export function asyncSlice(set: Set<AsyncSlice<null>>): AsyncSlice<null> {
  return { loaded: false, busy: false, notice: null, saveError: null, dismissSaveError: () => set({ saveError: null }) }
}

/** `load()` for a store with `loadError`: a failed first read sets it, so the screen can offer to try again. */
export function withLoad<S extends { loadError: boolean }>(ctx: Pick<Ctx<S>, 'set' | 'refresh'>) {
  const set = ctx.set as Set<{ loadError: boolean }>
  return async (): Promise<void> => {
    try {
      await ctx.refresh()
    } catch {
      set({ loadError: true })
    }
  }
}

export interface SaveOptions<S> {
  /** Set together with `busy: true` when the action starts. */
  start?: Partial<S>
  /** Set together with `busy: false` when it ends. */
  end?: Partial<S>
  /** Says an error the store knows about; returns true when it did. Any other error sets `saveError`. */
  handle?: (e: unknown) => boolean
}

/**
 * Runs a write, then reads everything again so the screen matches what is stored. `busy` is always cleared.
 * True when it saved. `fn` may return false to say it stopped and has already said why: nothing more is set then.
 */
export async function runSave<S>(
  ctx: Ctx<S>,
  fn: () => Promise<void | false>,
  opts: SaveOptions<S> = {}
): Promise<boolean> {
  const set = ctx.set as Set<Pick<AsyncSlice, 'busy' | 'saveError'>>
  set({ ...opts.start, busy: true })
  try {
    if ((await fn()) === false) return false
    set({ saveError: null })
    return true
  } catch (e) {
    if (!opts.handle?.(e)) set({ saveError: ctx.saveFailed })
    return false
  } finally {
    try {
      await ctx.refresh()
    } catch {
      /* the banner already says it did not work */
    }
    set({ ...opts.end, busy: false })
  }
}

/** Runs an action that may call Claude. The notice is cleared first; Claude's errors, and the `known` ones by their message, become the notice. */
export function runClaude<S extends AsyncSlice>(
  ctx: ClaudeCtx<S>,
  fn: () => Promise<void | false>,
  known: ReadonlyArray<abstract new (...args: never[]) => Error> = []
): Promise<boolean> {
  const set = ctx.set as Set<AsyncSlice>
  return runSave(ctx, fn, {
    start: { notice: null } as Partial<S>,
    handle(e) {
      if (e instanceof AiError) set({ notice: ctx.aiNotice(e.code) })
      else if (known.some((k) => e instanceof k)) set({ notice: (e as Error).message })
      else return false
      return true
    }
  })
}
