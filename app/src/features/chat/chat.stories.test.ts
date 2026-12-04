// Interview stories (#354, docs/specs/interviews.md): built by code from confirmed facts, blanks left for the person,
// saved with Save, edits checked again, removed with Undo, and offered by the Interview coach through buildStory.
import { describe, expect, it } from 'vitest'
import { TOOLS, type ToolContext } from '../../ai/tools'
import { STORY_BLANKS, buildStory, checkStory, storiesFor } from '../../honesty/stories'
import type { FitRead, Rec, Story } from '../../model/types'
import { AT, aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { createChatStore } from './chatStore'
import { INTERVIEW_HELLO } from './copy'

const confirmAll = (recs: Rec[]): Rec[] => recs.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' } }))
const ALL = confirmAll(RESUME_RECORDS)
const conv = ALL.find((r) => r.kind === 'achievement' && /conversion/i.test(r.text))!

describe('building a story (#354)', () => {
  it('rests every part on a confirmed fact or leaves a blank; Task is always the person’s', () => {
    const s = buildStory('raising conversion', ALL)!
    expect(s.parts.action.facts).toEqual([conv.id])
    expect(s.parts.action.text).toMatch(/^I raised trial-to-active conversion/)
    expect(s.parts.task).toEqual({ text: '', facts: [], blank: true })
    // The fact has figures, so the result names them; the situation is the confirmed role.
    expect(s.parts.result.text).toMatch(/^Finish with the figures your fact gives: /)
    // A label, never a claim about the person; and no story at all when no fact shares a word with the theme.
    expect(s.title).toMatch(/^Story from /)
    expect(buildStory('Kubernetes in production', ALL)).toBeNull()
    expect(s.parts.situation.facts).toHaveLength(1)
    expect(checkStory(s, ALL)).toBeNull()
  })

  it('never rests on an unconfirmed or rejected fact', () => {
    const none = RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'unreviewed' as const } }))
    expect(buildStory('raising conversion', none)).toBeNull()
    const rejected = ALL.map((r) => (r.id === conv.id ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r))
    const s = buildStory('raising conversion', rejected)
    expect(s?.recordIds ?? []).not.toContain(conv.id)
  })

  it('leaves the result blank when the fact has no figure', () => {
    const plain = ALL.map((r) => (r.id === conv.id ? { ...r, numbers: [], text: 'Ran the pricing review' } : r))
    const s = buildStory('pricing review', plain, { recordId: conv.id })!
    expect(s.parts.result.blank).toBe(true)
    expect(STORY_BLANKS.result).toMatch(/own words/)
  })

  it('a story with an invented result or figure fails its check (red team)', () => {
    const s = buildStory('raising conversion', ALL)!
    const invented = { ...s, parts: { ...s.parts, result: { text: 'That added $4M in revenue.', facts: [conv.id] } } }
    expect(checkStory(invented, ALL)).toMatchObject({ part: 'result', problem: 'number-not-in-records' })
    const promoted = {
      ...s,
      parts: { ...s.parts, action: { text: 'I led the whole pricing team.', facts: [conv.id] } }
    }
    expect(checkStory(promoted, ALL)).toMatchObject({ part: 'action' })
    // The person's own words in a blank are theirs, and not held to the facts.
    const own = {
      ...s,
      parts: { ...s.parts, task: { text: 'My manager asked me to fix churn.', facts: [], blank: true as const } }
    }
    expect(checkStory(own, ALL)).toBeNull()
  })
})

describe('matching stories to a job’s requirements (#356)', () => {
  const story = (over: Partial<Story>): Story => ({
    id: 's1',
    title: 'A conflict',
    theme: 'a conflict',
    parts: buildStory('raising conversion', ALL)!.parts,
    recordIds: [],
    targetIds: [],
    createdAt: AT,
    updatedAt: AT,
    ...over
  })
  const req = TARGET.requirements.find((q) => q.tier === 'core')!
  it('matches by a record the fit read gives for the requirement, or by the requirement’s main word', () => {
    const fit = {
      items: [{ requirementId: req.id, result: 'met', recordIds: [conv.id], note: '' }]
    } as unknown as FitRead
    expect(storiesFor(req.id, TARGET, fit, [story({ recordIds: [conv.id] })], ALL)).toHaveLength(1)
    // A role on its own is never evidence.
    const role = ALL.find((r) => r.kind === 'position')!
    const roleFit = {
      items: [{ requirementId: req.id, result: 'met', recordIds: [role.id], note: '' }]
    } as unknown as FitRead
    expect(storiesFor(req.id, TARGET, roleFit, [story({ recordIds: [role.id] })], ALL)).toHaveLength(0)
    expect(storiesFor(req.id, TARGET, null, [story({ recordIds: [conv.id] })])).toHaveLength(0)
    const main = req.text
      .toLowerCase()
      .match(/\p{L}{4,}/gu)!
      .sort((a, b) => b.length - a.length)[0]
    expect(storiesFor(req.id, TARGET, null, [story({ theme: `my ${main} work` })])).toHaveLength(1)
  })
})

describe('the Story card in a conversation (#354)', () => {
  async function start(chat: unknown[] = []) {
    const rt = fakeRuntime({ ai: { secondOpinion: { verdicts: [] } }, chat } as never)
    const repo = await seededRepo(rt, {
      records: ALL,
      conversations: [
        aConversation({ id: 'c1', coach: 'interview', messages: [aCoachMessage([INTERVIEW_HELLO], 'h', 'interview')] })
      ]
    })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'interview', chat: true })
    await store.getState().load()
    return { rt, repo, store }
  }
  const storyMsg = (s: ReturnType<typeof createChatStore>) =>
    s.getState().conv!.messages.find((m) => m.blocks.some((b) => b.kind === 'card' && b.card.type === 'story'))!

  it('the Interview coach builds one with buildStory; Save stores it; an edit that adds a figure is refused', async () => {
    const { store, repo, rt } = await start([
      [{ toolCall: { name: 'buildStory', input: { theme: 'raising conversion' } } }],
      [{ text: 'Here is a story to practise.' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'help me practise an answer about raising conversion' }])
    expect(rt.chatCalls[0].tools).toContain('buildStory')
    const msg = storyMsg(store)
    expect(await store.getState().saveStory(msg.id)).toBeNull()
    const [saved] = await repo.stories.all()
    expect(saved.parts.action.facts).toEqual([conv.id])
    const bad = { ...saved.parts, action: { ...saved.parts.action, text: 'I raised conversion by 90%.' } }
    expect(await store.getState().editStory(saved.id, bad)).toMatch(/your facts don’t/)
    const mine = { ...saved.parts, task: { text: 'I was asked to lift trials.', facts: [], blank: true as const } }
    expect(await store.getState().editStory(saved.id, mine)).toBeNull()
    expect((await repo.stories.get(saved.id))?.parts.task.text).toBe('I was asked to lift trials.')
  })

  it('Remove deletes it, and Undo puts it back', async () => {
    const { store, repo } = await start()
    store.setState({ mode: 'guided' } as never)
    await store.getState().send([{ kind: 'words', text: 'build me a story about raising conversion' }])
    const msg = storyMsg(store)
    await store.getState().saveStory(msg.id)
    await store.getState().removeStory(msg.id)
    expect(await repo.stories.all()).toEqual([])
    await store.getState().undoRemoveStory(msg.id)
    expect(await repo.stories.all()).toHaveLength(1)
  })

  it('listStories gives ids, titles, themes and record ids, never the person’s own words', async () => {
    const s = { ...buildStory('raising conversion', ALL)!, id: 's1', createdAt: AT, updatedAt: AT }
    s.parts.task = { text: 'PRIVATE-WORDS', facts: [], blank: true }
    const out = await TOOLS.listStories.run({ stories: [s] } as unknown as ToolContext, {})
    expect(out).toEqual([{ id: 's1', title: s.title, theme: s.theme, recordIds: s.recordIds }])
    expect(JSON.stringify(out)).not.toContain('PRIVATE-WORDS')
  })
})
