import { artifactRuntime } from './artifact'
import { localRuntime, type LocalSeed } from './local'
import { AiError, type AiErrorCode, type Runtime } from './types'

export * from './types'
export { localRuntime } from './local'
export { artifactRuntime } from './artifact'

let memo: Promise<Runtime> | null = null

/**
 * A seed set before the app starts (`window.__CAREEROS_SEED__`, used by the browser tests). An AI answer of
 * `{ "__error": "unavailable" }` stands for `new AiError('unavailable')`. Only the local runtime reads it.
 */
function localSeed(): LocalSeed {
  const raw = (globalThis as { __CAREEROS_SEED__?: LocalSeed }).__CAREEROS_SEED__
  if (!raw || typeof raw !== 'object') return { download: true }
  const ai =
    raw.ai &&
    Object.fromEntries(
      Object.entries(raw.ai).map(([task, v]) => {
        const code = v && typeof v === 'object' ? (v as { __error?: unknown }).__error : undefined
        return [task, typeof code === 'string' ? new AiError(code as AiErrorCode) : v]
      })
    )
  return { ...raw, ...(ai ? { ai } : {}), download: true }
}

/**
 * Artifact adapter when the host provides window.claude, else the local stand-in. A failed start is not remembered.
 * The release build never falls back: without window.claude it fails, so the app says it can't reach the saved data
 * instead of keeping what the person types in memory only. It never reads the test seed.
 */
export function getRuntime(release: boolean = __RELEASE__): Promise<Runtime> {
  if (!memo) {
    const claude = (globalThis as { claude?: { use(name: string): Promise<any> } }).claude
    // __RELEASE__ is a build constant, so the release bundle leaves the stand-in and the seed out entirely.
    const made =
      claude && typeof claude.use === 'function'
        ? artifactRuntime(claude)
        : __RELEASE__
          ? Promise.reject(new Error('no-host'))
          : release
            ? Promise.reject(new Error('no-host'))
            : Promise.resolve(localRuntime(localSeed()))
    memo = made
    made.catch(() => {
      if (memo === made) memo = null
    })
  }
  return memo
}
