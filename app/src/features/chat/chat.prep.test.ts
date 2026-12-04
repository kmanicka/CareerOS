// Prep for one job's interview (#356, docs/specs/interviews.md): areas from the job's requirements, stories matched by
// code, the general system-design note, and Build a story / Practise this from the card.
import { describe, expect, it } from 'vitest'
import { TOOLS, type ToolContext } from '../../ai/tools'
import { hasSystemDesign } from '../../ai/tools/interviewPrep'
import { buildStory } from '../../honesty/stories'
import type { FitRead, Rec, Story } from '../../model/types'
import { AT, aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { cardBlocks } from './claude'
import { createChatStore } from './chatStore'
import { INTERVIEW_HELLO, SYSTEM_DESIGN_GENERAL } from './copy'

const ALL: Rec[] = RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' } }))
const conv = ALL.find((r) => r.kind === 'achievement' && /conversion/i.test(r.text))!
const core = TARGET.requirements.find((q) => q.tier === 'core')!

describe('interviewPrep (#356)', () => {
  it('lists each requirement but a must-have only the person answers, with the stories that fit, by code', async () => {
    const story: Story = { ...buildStory('conversion', ALL)!, id: 's1', createdAt: AT, updatedAt: AT }
    const fit = {
      targetId: TARGET.id,
      items: [{ requirementId: core.id, result: 'met', recordIds: [conv.id], note: '' }]
    } as unknown as FitRead
    const out = (await TOOLS.interviewPrep.run(
      {
        targets: [TARGET],
        fits: new Map([[TARGET.id, fit]]),
        stories: [story],
        records: ALL
      } as unknown as ToolContext,
      { targetId: TARGET.id }
    )) as { areas: { requirementId: string; storyIds: string[] }[] }
    expect(out.areas.find((x) => x.requirementId === core.id)?.storyIds).toEqual(['s1'])
    expect(out.areas.some((x) => TARGET.requirements.find((q) => q.id === x.requirementId)?.tier === 'gate')).toBe(
      false
    )
    expect(await TOOLS.interviewPrep.run({ targets: [] } as unknown as ToolContext, { targetId: 'gone' })).toEqual({
      card: 'none',
      refused: 'no-job'
    })
  })

  it('knows a system-design round from the role or a requirement, and its note is general, with no figure', () => {
    expect(hasSystemDesign('Staff Engineer', [{ text: 'Experience with system design at scale' }])).toBe(true)
    expect(hasSystemDesign('Product Manager', [{ text: 'SQL' }])).toBe(false)
    for (const line of SYSTEM_DESIGN_GENERAL) expect(line).not.toMatch(/\d/)
  })
})

describe('the Prep card in a job’s conversation (#356)', () => {
  async function start() {
    const rt = fakeRuntime({ ai: { route: { action: 'none' } } } as never)
    const repo = await seededRepo(rt, {
      records: ALL,
      targets: [TARGET],
      conversations: [
        aConversation({
          id: 'c1',
          coach: 'interview',
          topic: { kind: 'job', targetId: TARGET.id },
          messages: [aCoachMessage([INTERVIEW_HELLO], 'h', 'interview')]
        })
      ]
    })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'interview' })
    await store.getState().load()
    return { store }
  }
  const cards = (s: Awaited<ReturnType<typeof start>>['store'], type: string) =>
    s
      .getState()
      .conv!.messages.flatMap((m) => m.blocks)
      .filter((b) => b.kind === 'card' && b.card.type === type)

  it('"interview prep" gives the card; Build a story and Practise this add a Story card and a mock for the job', async () => {
    const { store } = await start()
    await store.getState().send([{ kind: 'words', text: 'interview prep please' }])
    expect(cards(store, 'interview-prep')).toHaveLength(1)
    // #477: then the hand-over to the Networking coach, to find someone who knows how they interview.
    expect(cards(store, 'handover')).toEqual([{ kind: 'card', card: { type: 'handover', to: 'networking' } }])
    // A story only when a confirmed fact shares a word with the requirement; else the honest line, never a forced one.
    await store.getState().prepStory(TARGET.id, core.id)
    const said = JSON.stringify(store.getState().conv!.messages.at(-1))
    expect(cards(store, 'story').length + (said.includes('None of your confirmed facts') ? 1 : 0)).toBe(1)
    await store.getState().prepPractise(TARGET.id, 'startup-cto')
    expect(cards(store, 'mock')[0]).toMatchObject({ card: { interviewer: 'startup-cto', targetId: TARGET.id } })
  })
})

describe('Claude’s Prep card (#477)', () => {
  it('is followed by the hand-over to the Networking coach, once', () => {
    const input = { records: ALL, targets: new Map([[TARGET.id, TARGET]]) }
    const prep = { card: 'interview-prep', targetId: TARGET.id }
    expect(cardBlocks([prep], input, '')).toEqual([
      { kind: 'card', card: { type: 'interview-prep', targetId: TARGET.id } },
      { kind: 'card', card: { type: 'handover', to: 'networking' } }
    ])
    expect(cardBlocks([prep, { card: 'handover', to: 'career' }], input, '')).toHaveLength(2)
  })
})
