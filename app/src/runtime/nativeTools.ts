import type { SampleTool } from './platform'
import type { ChatTool } from './types'

// Spike #503 (docs/proofs/SPIKE-NATIVE-TOOLS.md): the page's tools in the shape `sample` runs itself (contract 0.2.99),
// to compare with the abort-and-feed loop in artifact.ts (`chatOver`). Not wired in: phase 2 keeps the app's own loop.
// It shows that the loop's checks can run inside `execute`: `handle` is the body of one call in ai/chat.ts (allow-list,
// limits, repeat check, the tool itself), and this file only fits its answer to what the platform takes.

/** One tool call as Claude made it. */
export interface NativeCall {
  name: string
  input: Record<string, unknown>
}

/** What the app's loop decides for one call: a result Claude reads, an error Claude reads, or stop the whole message. */
export type NativeAnswer = { content: string; isError?: boolean } | { stop: 'repeat' }

/** The most one tool result may hold (sample.d.ts: "JSON-encoded, at most 32 KB"). */
export const MAX_RESULT_BYTES = 32 * 1024

/**
 * The tools as `sample` takes them. The platform starts a round's calls together; here they run one at a time, in the
 * order Claude made them, so limits count calls as the app's loop does. An error answer is thrown, so Claude reads
 * "Error: <content>" and carries on; a stop answer calls `stop` (which aborts the call) and throws.
 */
export function nativeTools(
  tools: readonly ChatTool[],
  handle: (call: NativeCall, signal: AbortSignal) => Promise<NativeAnswer>,
  stop: () => void
): SampleTool[] {
  let queue: Promise<unknown> = Promise.resolve()
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
    execute(input, context) {
      const run = async () => {
        if (context.signal.aborted) throw new Error('stopped')
        const answer = await handle({ name: t.name, input: { ...input } }, context.signal)
        if ('stop' in answer) {
          stop()
          throw new Error('stopped')
        }
        if (answer.isError) throw new Error(answer.content)
        if (new TextEncoder().encode(answer.content).length > MAX_RESULT_BYTES) throw new Error('result-too-large')
        return answer.content
      }
      const result = queue.then(run)
      queue = result.catch(() => undefined)
      return result
    }
  }))
}
