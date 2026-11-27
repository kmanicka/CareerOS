import type { AiErrorCode } from '../runtime/types'
export { AiError } from '../runtime/types'
export type { AiErrorCode } from '../runtime/types'

const MESSAGES: Record<AiErrorCode, string> = {
  unavailable: "Claude isn't available in this view. You can still do this by hand.",
  declined: 'Claude is turned off for this page. You can still do this by hand.',
  'rate-limited': 'Claude is busy. Try again in a minute.',
  'too-long': "That's too long to read in one go. Paste a shorter section.",
  failed: "That didn't work. Try again, or do this by hand.",
  cancelled: ''
}

/** @internal test seam */
export function aiMessage(code: AiErrorCode): string {
  return MESSAGES[code]
}

/** The notice to show for an error, or null when there is nothing to say (the person cancelled). */
export function aiNotice(code: AiErrorCode): string | null {
  return code === 'cancelled' ? null : MESSAGES[code]
}
