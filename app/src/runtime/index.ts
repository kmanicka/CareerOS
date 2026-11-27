import { artifactRuntime } from './artifact'
import { localRuntime } from './local'
import type { Runtime } from './types'

export * from './types'
export { localRuntime } from './local'
export { artifactRuntime } from './artifact'

let memo: Promise<Runtime> | null = null

/** Artifact adapter when the host provides window.claude, else the local stand-in. */
export function getRuntime(): Promise<Runtime> {
  if (!memo) {
    const claude = (globalThis as { claude?: { use(name: string): Promise<any> } }).claude
    memo = claude && typeof claude.use === 'function' ? artifactRuntime(claude) : Promise.resolve(localRuntime())
  }
  return memo
}
