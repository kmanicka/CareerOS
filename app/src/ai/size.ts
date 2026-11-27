import type { Runtime } from '../runtime/types'

/** The most a saved source may hold, in UTF-8 bytes. A saved document must stay under the store's size limit. */
export const MAX_SOURCE_BYTES = 200_000

/** The length of a text in UTF-8 bytes, which is how prompts and saved documents are measured. */
export const byteLength = (text: string): number => new TextEncoder().encode(text).length

/** True when a prompt fits what Claude accepts here, counted in bytes. */
export async function fitsPrompt(rt: Runtime, prompt: string): Promise<boolean> {
  return byteLength(prompt) <= (await rt.ai.maxPromptBytes())
}
