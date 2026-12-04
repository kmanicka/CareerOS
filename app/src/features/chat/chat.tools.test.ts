// The router and the fixed workflows become tools (PRD v2.5 section 5.1, #515): with chat on, Claude decides what the
// person's own words ask for, through its tools; batch reading and the mock interview run through the tool path and
// keep their run documents. Code still answers a crisis and sorts anything pasted, and the set replies answer where
// chat can't run.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import posting from '../../../fixtures/ai/readPosting.acme.json'
import type { CoachId } from '../../model/types'
import type { ChatTurn } from '../../runtime/local'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RECORDS } from '../../test/fixtures/fitFixtures'
import { createChatStore } from './chatStore'
import { BY_HAND, CAREER_HELLO, SAW_LINKS } from './copy'

const POSTING = readFileSync(join(__dirname, '../../../fixtures/postings/acme-senior-pm.txt'), 'utf8')
const URLS = ['https://boards.acme.example.test/jobs/4012', 'https://jobs.globex.example.test/88']

async function storeWith(chat: ChatTurn[] | null, flag = true, coach: CoachId = 'career') {
  const rt = fakeRuntime({
    ai: { readPosting: () => JSON.parse(JSON.stringify(posting)), secondOpinion: { verdicts: [] } },
    pages: Object.fromEntries(URLS.map((u) => [u, POSTING])),
    ...(chat ? { chat } : {})
  } as never)
  const repo = await seededRepo(rt, {
    records: RECORDS,
    conversations: [aConversation({ id: 'c1', coach, messages: [aCoachMessage([CAREER_HELLO], 'h', coach)] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach, chat: flag })
  await store.getState().load()
  const said = () => JSON.stringify(store.getState().conv!.messages)
  const cards = () =>
    store.getState().conv!.messages.flatMap((m) => m.blocks.flatMap((b) => (b.kind === 'card' ? [b.card.type] : [])))
  return { rt, repo, store, said, cards }
}
const words = (text: string) => [{ kind: 'words' as const, text }]

describe('free text goes to Claude, not the router (#515)', () => {
  it('words the set replies know ("mock interview") are Claude’s to answer, through the mockInterview tool', async () => {
    const { rt, store, cards } = await storeWith(
      [
        [{ toolCall: { name: 'mockInterview', input: { interviewer: 'startup-cto' } } }],
        [{ text: 'Here is a mock interview.' }]
      ],
      true,
      'interview'
    )
    await store.getState().send(words('Can we do a mock interview?'))
    expect(rt.chatCalls.length).toBeGreaterThan(0)
    expect(cards()).toContain('mock')
  })

  it('a crisis is never sent to Claude: the set reply answers it', async () => {
    const { rt, store, cards } = await storeWith([[{ text: 'never reached' }]])
    await store.getState().send(words("I don't want to be alive anymore"))
    expect(rt.chatCalls).toHaveLength(0)
    expect(cards()).toContain('wellbeing')
  })

  it('anything pasted is sorted by code, and nothing is read until the person picks', async () => {
    const { rt, store, said } = await storeWith([[{ text: 'never reached' }]])
    await store.getState().send([{ kind: 'pasted', as: 'text', text: URLS.join('\n') }])
    expect(rt.chatCalls).toHaveLength(0)
    expect(said()).toContain(SAW_LINKS(2))
  })

  it('Claude unavailable mid-turn: the set reply answers, the message stays, and the notice shows', async () => {
    const { store, said } = await storeWith([[{ error: 'unavailable' }]])
    await store.getState().send(words('what now'))
    const msgs = store.getState().conv!.messages
    expect(JSON.stringify(msgs.at(-2))).toContain('what now')
    expect(said()).toContain(BY_HAND)
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: true })
  })
})

describe('batch reading through the tool path (#515)', () => {
  it('links in the person’s own words: Claude calls batchRead, and the readJobs run reads them with its run document', async () => {
    const own = `Can you read these two? ${URLS.join(' ')}`
    const { repo, store, cards } = await storeWith([
      [{ toolCall: { name: 'batchRead', input: { text: URLS.join(' ') } } }],
      [{ text: 'I’ll read them as jobs now.' }]
    ])
    await store.getState().send(words(own))
    const runs = await repo.runs.all()
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ workflow: 'readJobs' })
    expect(runs[0].steps.filter((s) => s.status === 'done').length).toBeGreaterThan(0)
    expect((await repo.targets.all()).length).toBe(2)
    expect(cards()).toContain('job')
  })

  it('a link Claude made up is never read', async () => {
    const { repo, store } = await storeWith([
      [{ toolCall: { name: 'batchRead', input: { text: `${URLS[0]} https://evil.example.test/x` } } }],
      [{ text: 'Done.' }]
    ])
    await store.getState().send(words(`Read these: ${URLS.join(' ')}`))
    expect(await repo.runs.all()).toHaveLength(0)
    expect(await repo.targets.all()).toHaveLength(0)
  })
})

describe('where chat can’t run, the set replies still answer (PRD v2.5 section 5.4)', () => {
  it('no chat on this surface: "mock interview" gets the guided mock interview', async () => {
    const { rt, store, cards } = await storeWith(null, true, 'interview')
    expect(store.getState().mode).toBe('guided')
    await store.getState().send(words('Can we do a mock interview?'))
    expect(rt.chatCalls).toHaveLength(0)
    expect(cards()).toContain('mock')
  })

  it('with the flag off: an open question gets the by-hand fallback', async () => {
    const { rt, store, said } = await storeWith([[{ text: 'never reached' }]], false)
    await store.getState().send(words('what now'))
    expect(rt.chatCalls).toHaveLength(0)
    expect(said()).toContain(BY_HAND)
  })
})
