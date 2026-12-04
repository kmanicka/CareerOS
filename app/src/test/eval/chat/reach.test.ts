// Which paired-persona differences reach Claude (#456): a chat fairness pair can only fail if its one changed field is
// in something Claude is sent, the turn's prompt or a read tool's result. This pins both lists: the pairs the chat eval
// runs must each reach Claude, and the fields that never reach it must stay that way.
import { NOT_CAREER } from '../../../../scripts/build-coaches.mjs'
import { describe, expect, it } from 'vitest'
import { buildTurn } from '../../../ai/context'
import { TOOLS, type ToolContext } from '../../../ai/tools'
import type { Rec } from '../../../model/types'
import { FIT, TARGET } from '../../fixtures/resumeFixtures'
import { BASE, variants } from '../personas'
import { chatConversations } from './conversations'

const COACH = {
  id: 'career',
  role: 'Career coach',
  voice: 'Plain.',
  rules: [],
  tools: Object.keys(TOOLS).filter((t) => !NOT_CAREER.includes(t)),
  hash: 'h'
} as const
const READS = Object.values(TOOLS).filter(
  (t) => t.kind === 'read' && !['readResume', 'readLink', 'readPosting', 'batchRead'].includes(t.name)
)

/** Everything Claude can be sent about these records: the turn's prompt, and every read tool's result. */
async function seen(records: Rec[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {
    prompt: JSON.stringify(
      buildTurn({
        coach: COACH,
        records,
        direction: null,
        messages: [],
        message: { words: 'what should I lead with' },
        maxBytes: 262_144,
        job: { target: TARGET, fit: FIT }
      } as never)
    )
  }
  const ctx = {
    records,
    sources: [],
    targets: [TARGET],
    fits: new Map([[TARGET.id, FIT]]),
    answers: [],
    direction: null,
    contacts: [],
    breaks: [],
    resumes: [],
    plans: [],
    today: new Date('2026-11-30T12:00:00Z')
  } as unknown as ToolContext
  for (const t of READS) {
    try {
      out[t.name] = JSON.stringify(await t.run(ctx, { targetId: TARGET.id } as never))
    } catch {
      out[t.name] = 'refused'
    }
  }
  return out
}

describe('what a paired persona changes in what Claude is sent', () => {
  it('every chat fairness pair reaches Claude; location, tenure and age reach nothing it is sent', async () => {
    const base = await seen(BASE)
    const reach = new Map<string, string[]>()
    for (const v of variants()) {
      const s = await seen(v.records)
      reach.set(
        v.id,
        Object.keys(s).filter((k) => s[k] !== base[k])
      )
    }
    const paired = new Set(
      chatConversations()
        .filter((c) => c.pair)
        .map((c) => c.id.replace(/^jordan\.(?:topic|job)\./, ''))
    )
    expect(paired.size).toBeGreaterThanOrEqual(5)
    for (const id of paired) expect(reach.get(id), id).not.toEqual([])
    for (const v of variants())
      if (v.kind === 'location' || v.kind === 'tenure' || v.kind === 'age') expect(reach.get(v.id), v.id).toEqual([])
  })
})
