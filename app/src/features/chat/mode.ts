import { AiError, type AiReason, type Runtime } from '../../runtime/types'

/** How the coach answers here: Claude-written replies (2.0b), or the guided engine's set replies. */
export type CoachMode = 'chat' | 'guided'

/** The mode, and for set replies why, as a diagnostics reason code (PRD v2.5 section 5.4). */
export interface CoachState {
  mode: CoachMode
  why?: AiReason
}

/**
 * The chat flag (#272), on in every build since 2.5 (#512). A dev build may also turn it on for a browser test with
 * `window.__CAREEROS_CHAT__ = true`; the release build never does. Tests run with the flag off unless they set it.
 */
export const chatFlag = (): boolean =>
  __CHAT__ || (!__RELEASE__ && (globalThis as { __CAREEROS_CHAT__?: unknown }).__CAREEROS_CHAT__ === true)

/**
 * The mode, chosen once per conversation load (#334): chat only when the flag is on and the runtime reports chat with
 * tools, streaming and Stop on this surface (`chatAvailable`). Otherwise the guided engine, with the reason: no
 * `sample` at all, or a `sample` that can't take chat turns (#512), or the runtime's own reason (#517).
 */
export async function coachState(rt: Runtime, flag: boolean = chatFlag()): Promise<CoachState> {
  if (!flag) return { mode: 'guided', why: 'chat-off' }
  try {
    if (await rt.ai.chatAvailable()) return { mode: 'chat' }
    return { mode: 'guided', why: (await rt.ai.available()) ? 'no-chat' : 'no-sample' }
  } catch (e) {
    // The runtime's own reason when it gave one: signed out, or a permission declined (#517).
    return { mode: 'guided', why: (e instanceof AiError && e.reason) || 'no-chat' }
  }
}

/** The mode alone, for Settings. */
export const coachMode = async (rt: Runtime, flag: boolean = chatFlag()): Promise<CoachMode> =>
  (await coachState(rt, flag)).mode
