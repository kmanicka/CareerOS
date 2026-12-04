import type { Runtime } from '../runtime/types'
import { AiError } from './errors'

/** The most a saved source may hold, in UTF-8 bytes. A saved document must stay under the store's size limit. */
export const MAX_SOURCE_BYTES = 200_000

/** The most the state summary in a coach turn may take, in UTF-8 bytes (ai/state.ts caps its lists to stay under). */
export const MAX_STATE_BYTES = 3_000

/** The length of a text in UTF-8 bytes, which is how prompts and saved documents are measured. */
export const byteLength = (text: string): number => new TextEncoder().encode(text).length

/**
 * True when a prompt fits what Claude accepts here, counted in bytes.
 * @internal test seam
 */
export async function fitsPrompt(rt: Runtime, prompt: string): Promise<boolean> {
  return byteLength(prompt) <= (await rt.ai.maxPromptBytes())
}

/** Refuses a prompt that does not fit what Claude accepts here, as too long. Run it before runTask. */
export async function assertFits(rt: Runtime, prompt: string): Promise<void> {
  if (!(await fitsPrompt(rt, prompt))) throw new AiError('too-long')
}
