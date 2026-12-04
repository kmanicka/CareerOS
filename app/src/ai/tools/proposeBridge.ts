import { z } from 'zod'
import { CAPABILITIES as C } from '../../workflows/capabilities'
import { runTask } from '../task'
import { suggestBridge } from '../tasks/suggestBridge'
import { tool, type CardRef } from './types'
import { live } from './data'

export const proposeBridge = tool({
  name: 'proposeBridge',
  kind: 'propose',
  description:
    'Offers a Bridge wording card for one fact: the person’s own words for it in their new field, with up to three checked suggestions. Never saves.',
  input: z.object({ recordId: z.string(), text: z.string().optional() }),
  output: z.object({ card: z.string() }).catchall(z.unknown()),
  checks: ['Bridge check on each suggestion (honesty/bridge.ts)', 'filler list', 'never saves'],
  run: async (ctx, i): Promise<CardRef> => {
    const records = live(ctx)
    const fact = records.find((r) => r.id === i.recordId)
    if (!fact) return { card: 'none', refused: 'unknown-record' }
    const suggestions: string[] = []
    // Claude's own wording, if it gave one, is only a suggestion, and passes the same check as the rest.
    if (i.text?.trim()) {
      const r = C.proposeBridge.run({ records, recordId: i.recordId, text: i.text })
      if (r.ok) suggestions.push(r.text)
    }
    if (ctx.rt) {
      try {
        const out = await runTask(
          ctx.rt,
          suggestBridge,
          { fact, records, field: ctx.direction?.wants ?? '' },
          ctx.signal
        )
        for (const w of out.wordings) if (!suggestions.includes(w)) suggestions.push(w)
      } catch {
        // Without Claude the card works as in 2.0a: the person writes their own words.
      }
    }
    return { card: 'bridge', recordId: fact.id, suggestions: suggestions.slice(0, 3) }
  }
})
