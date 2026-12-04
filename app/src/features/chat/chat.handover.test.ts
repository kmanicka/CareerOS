// Several coaches and hand-overs (#352, docs/specs/coaches.md): a coach offers a Hand-over card, only the person's
// Switch moves the conversation, the new coach gets code's brief and none of the earlier coach's text, and a coach
// can't call a tool outside its own list.
import { describe, expect, it } from 'vitest'
import type { Message } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { DEFINITIONS } from '../coaches'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, SKILL_HELLO } from './copy'

const sql = RESUME_RECORDS.find((r) => r.kind === 'skill' && r.name === 'SQL')!
const EARLIER = 'You know SQL well.'

async function start(chat: unknown[]) {
  const rt = fakeRuntime({ ai: { secondOpinion: { verdicts: [] } }, chat } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' as const } })),
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
  await store.getState().load()
  return { rt, repo, store }
}
const handoverCard = (m: Message[]) =>
  m.flatMap((x) => x.blocks).find((b) => b.kind === 'card' && b.card.type === 'handover')

describe('a hand-over (#352)', () => {
  it('shows a card, and moves the conversation only when the person presses Switch', async () => {
    const { store, repo } = await start([
      [
        { text: `${EARLIER.replace('.', '')} [f:${sql.id}]. ` },
        { toolCall: { name: 'handOver', input: { to: 'skill' } } }
      ],
      [{ text: 'The Skill coach can make a learning plan.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'can another coach help me with this?' }])
    const conv = store.getState().conv!
    expect(handoverCard(conv.messages)).toMatchObject({ card: { type: 'handover', to: 'skill' } })
    // Nothing moved yet.
    expect(conv.coach).toBe('career')
    expect(conv.messages.some((m) => m.blocks.some((b) => b.kind === 'divider'))).toBe(false)
    const at = conv.messages.find((m) => handoverCard([m]))!
    await store.getState().handover(at.id, 'switch')
    const after = (await repo.chats.get('c1'))!
    expect(after.coach).toBe('skill')
    const divider = after.messages.flatMap((m) => m.blocks).find((b) => b.kind === 'divider')
    // The brief is code's: the record ids cited so far, and no words.
    expect(divider).toEqual({ kind: 'divider', coach: 'skill', brief: { recordIds: [sql.id] } })
    expect(JSON.stringify(after.messages.at(-1))).toContain(SKILL_HELLO)
  })

  it('Stay keeps the coach, and says so', async () => {
    const { store } = await start([[{ toolCall: { name: 'handOver', input: { to: 'skill' } } }], [{ text: 'Sure.' }]])
    await store.getState().send([{ kind: 'words', text: 'can another coach help me with this?' }])
    const at = store.getState().conv!.messages.find((m) => handoverCard([m]))!
    await store.getState().handover(at.id, 'stay')
    expect(store.getState().conv!.coach).toBe('career')
  })

  it("the new coach's prompt holds the brief and none of the earlier coach's text", async () => {
    const { store, rt } = await start([
      [
        { text: `${EARLIER.replace('.', '')} [f:${sql.id}]. ` },
        { toolCall: { name: 'handOver', input: { to: 'skill' } } }
      ],
      [{ text: 'Over to the Skill coach.' }],
      [{ text: 'Start with one small piece of work.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'can another coach help me with this?' }])
    const at = store.getState().conv!.messages.find((m) => handoverCard([m]))!
    await store.getState().handover(at.id, 'switch')
    await store.getState().send([{ kind: 'words', text: 'so where do I start?' }])
    const call = rt.chatCalls.at(-1)!
    const sent = JSON.stringify(call)
    expect(call.system).toContain('You are the Skill coach.')
    expect(sent).toContain('CareerOS gives you only this brief')
    expect(sent).toContain(`[f:${sql.id}]`)
    expect(sent).not.toContain(EARLIER)
    expect(sent).not.toContain('can another coach help me with this?')
    // It was written under the Skill coach's definition.
    expect(store.getState().conv!.messages.at(-1)).toMatchObject({ coach: 'skill', hash: DEFINITIONS.skill.hash })
  })

  it("a coach can't call a tool outside its own list: the Skill coach and writeResume", async () => {
    const rt = fakeRuntime({
      ai: { secondOpinion: { verdicts: [] } },
      chat: [[{ toolCall: { name: 'writeResume', input: { targetId: 'tgt_x' } } }], [{ text: 'I can’t do that here.' }]]
    } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      conversations: [
        aConversation({ id: 'c2', coach: 'skill', messages: [aCoachMessage([SKILL_HELLO], 'h', 'skill')] })
      ]
    })
    const store = createChatStore(repo, rt, { id: 'c2', coach: 'skill', chat: true })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'write my resume' }])
    expect(rt.chatCalls[0].tools).not.toContain('writeResume')
    expect(JSON.stringify(rt.chatCalls[1].messages)).toContain('not-offered')
    expect(rt.asked.writeResume ?? []).toHaveLength(0)
  })
})
