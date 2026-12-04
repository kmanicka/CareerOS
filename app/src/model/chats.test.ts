import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { MAX_PASTE_BYTES, PAGE_BYTES } from '../runtime/limits'
import { aCoachMessage, aConversation, aPersonMessage, AT } from '../test/builders'
import { exportBackup, importBackup } from './backup'
import { createRepo, paginate } from './repo'
import { ConversationSchema } from './schemas'
import { MAX_OWN_WORDS, type Conversation, type Message } from './types'

const full = (): Conversation =>
  aConversation({
    id: 'conv_a',
    topic: { kind: 'job', targetId: 'tgt_1' },
    messages: [
      aCoachMessage(['I can help with jobs.'], 'm1'),
      aPersonMessage('Hello there', 'm2'),
      {
        id: 'm3',
        at: AT,
        from: 'person',
        blocks: [
          { kind: 'pasted', as: 'link', text: 'https://acme.example/jobs/1' },
          { kind: 'file', name: 'resume.pdf', size: 1200 }
        ]
      },
      {
        id: 'm4',
        at: AT,
        from: 'coach',
        coach: 'skill',
        blocks: [
          { kind: 'divider', coach: 'skill' },
          {
            kind: 'sentences',
            items: [{ text: 'Your facts include your role as Analyst at Acme.', facts: ['rec_1'] }],
            leftOut: [{ rule: 'number-not-in-records' }],
            checkedAgainst: ['rec_1']
          },
          { kind: 'card', card: { type: 'source', sourceId: 'src_1' } },
          { kind: 'note', text: 'A note' },
          {
            kind: 'card',
            card: { type: 'draft', draftId: 'draft_1' }
          },
          {
            kind: 'card',
            card: { type: 'contact', quote: 'Priya works at Acme', name: 'Priya', company: 'Acme', contactId: 'c_1' }
          },
          { kind: 'card', card: { type: 'flags', notes: [{ key: 'gap:a+b', text: 'I cared for a parent.' }] } },
          { kind: 'replies', options: ['read-job', 'just-talk'], picked: 'just-talk', about: 'm3' }
        ]
      }
    ]
  })

describe('conversation schema', () => {
  it('round-trips every kind of block', () => {
    const conv = full()
    expect(ConversationSchema.parse(JSON.parse(JSON.stringify(conv)))).toEqual(conv)
  })

  it('loads a mock from before 2.5 whose interviewer is gone, as the startup CTO (#507)', () => {
    const mock = (interviewer: string) =>
      aConversation({
        messages: [
          {
            id: 'm1',
            at: AT,
            from: 'coach',
            coach: 'interview',
            blocks: [
              { kind: 'card', card: { type: 'mock', interviewer, turns: [{ question: 'Tell me about yourself.' }] } }
            ]
          }
        ] as Message[]
      })
    const read = ConversationSchema.parse(mock('nhs-ward-manager'))
    expect(read.messages[0].blocks[0]).toMatchObject({ card: { type: 'mock', interviewer: 'startup-cto' } })
    expect(ConversationSchema.parse(mock('startup-cto'))).toEqual(mock('startup-cto'))
    expect(ConversationSchema.safeParse(mock('hiring-panel')).success).toBe(false)
  })

  it.each([
    // A coach's id is open since 2.5 (PRD v2.5 6.4): a person's own coach has one of its own, but never an empty one.
    ['an empty coach id', (c: Conversation) => ({ ...c, coach: '' })],
    ['an unknown block', (c: Conversation) => ({ ...c, messages: [{ ...c.messages[0], blocks: [{ kind: 'html' }] }] })],
    [
      'an unknown reply',
      (c: Conversation) => ({
        ...c,
        messages: [{ ...c.messages[0], blocks: [{ kind: 'replies', options: ['delete-everything'] }] }]
      })
    ],
    ['a message with no blocks', (c: Conversation) => ({ ...c, messages: [{ ...c.messages[0], blocks: [] }] })],
    [
      'a coach message without its coach',
      (c: Conversation) => {
        const { coach: _coach, ...m } = c.messages[0] as Extract<Message, { from: 'coach' }>
        void _coach
        return { ...c, messages: [m] }
      }
    ],
    [
      'own words that are too long to be own words',
      (c: Conversation) => ({
        ...c,
        messages: [aPersonMessage('x'.repeat(MAX_OWN_WORDS))]
      })
    ],
    ['a job topic without its job', (c: Conversation) => ({ ...c, topic: { kind: 'job' } })],
    ['an empty title', (c: Conversation) => ({ ...c, title: '' })],
    [
      'a draft whose day applied is not a day',
      (c: Conversation) => ({
        ...c,
        messages: [
          {
            ...c.messages[0],
            blocks: [
              {
                kind: 'card',
                card: { type: 'draft', kind: 'who', targetId: 't', facts: [], leftOut: [], appliedOn: 'last week' }
              }
            ]
          }
        ]
      })
    ],
    [
      'a contact card with no company',
      (c: Conversation) => ({
        ...c,
        messages: [
          {
            ...c.messages[0],
            blocks: [{ kind: 'card', card: { type: 'contact', quote: 'q', name: 'P', company: '' } }]
          }
        ]
      })
    ],
    [
      'an unknown card',
      (c: Conversation) => ({
        ...c,
        messages: [{ ...c.messages[0], blocks: [{ kind: 'card', card: { type: 'resume', text: 'Led everything' } }] }]
      })
    ]
  ])('rejects %s', (_, bad) => {
    expect(ConversationSchema.safeParse(bad(full())).success).toBe(false)
  })
})

describe('repo chats', () => {
  it('saves, lists heads without messages, gets the whole conversation and removes it', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.chats.save(full())
    await repo.chats.save(aConversation({ id: 'conv_b', title: 'Other' }))
    const heads = await repo.chats.list()
    expect(heads.map((h) => h.id).sort()).toEqual(['conv_a', 'conv_b'])
    expect(heads.every((h) => !('messages' in h) && !('pages' in h))).toBe(true)
    expect(await repo.chats.get('conv_a')).toEqual({ ...full(), rev: 1 })
    expect(await repo.chats.get('nope')).toBeNull()
    await repo.chats.remove('conv_a')
    expect(await repo.chats.get('conv_a')).toBeNull()
    expect((await repo.chats.list()).map((h) => h.id)).toEqual(['conv_b'])
    await repo.chats.remove('nope')
  })

  it('saves long conversations in pages under the store limit, and removes pages it no longer needs', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    const big = (i: number): Message => ({
      id: `m${i}`,
      at: AT,
      from: 'person',
      blocks: [{ kind: 'pasted', as: 'text', text: `${i} ${'y'.repeat(MAX_PASTE_BYTES - 10)}` }]
    })
    const messages = [big(0), big(1), big(2), aPersonMessage('short', 'm3')]
    await repo.chats.save(aConversation({ messages }))
    const pages = await rt.store.list<{ id: string; messages: Message[] }>('messages')
    expect(pages.length).toBe(3)
    for (const p of pages) expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThan(256 * 1024)
    expect((await repo.chats.get('conv_1'))?.messages).toEqual(messages)

    await repo.chats.save(aConversation({ messages: [aPersonMessage('only one', 'm9')], rev: 1 }))
    expect(await rt.store.list('messages')).toHaveLength(1)
    expect((await repo.chats.get('conv_1'))?.messages.map((m) => m.id)).toEqual(['m9'])
  })

  it('paginates by bytes and keeps the order', () => {
    const msgs = Array.from({ length: 50 }, (_, i) => aPersonMessage(`${i} ${'z'.repeat(1500)}`, `m${i}`))
    const pages = paginate(msgs)
    expect(pages.flat()).toEqual(msgs)
    for (const p of pages) expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThanOrEqual(PAGE_BYTES)
    expect(paginate([])).toEqual([])
  })

  it('fails loudly rather than returning a conversation with a page missing', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.chats.save(full())
    await rt.store.remove('messages', 'conv_a:0')
    await expect(repo.chats.get('conv_a')).rejects.toThrow(/missing/)
  })

  it('keeps Show checks off until it is set, and remembers it', async () => {
    const repo = createRepo(localRuntime().store)
    expect(await repo.prefs()).toEqual({ showChecks: false })
    await repo.setPrefs({ showChecks: true })
    expect(await repo.prefs()).toEqual({ showChecks: true })
  })

  it('wipe removes every conversation, its pages and the preferences', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.chats.save(full())
    await repo.setPrefs({ showChecks: true })
    await repo.wipe()
    expect(await rt.store.list('conversations')).toEqual([])
    expect(await rt.store.list('messages')).toEqual([])
    expect(await repo.prefs()).toEqual({ showChecks: false })
  })

  it('a backup holds the conversations and the preferences, and a restore puts them back', async () => {
    const from = createRepo(localRuntime().store)
    await from.chats.save(full())
    await from.setPrefs({ showChecks: true })
    const json = await exportBackup(from)
    const to = createRepo(localRuntime().store)
    await to.chats.save(aConversation({ id: 'conv_old' }))
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect((await to.chats.list()).map((h) => h.id)).toEqual(['conv_a'])
    expect(await to.chats.get('conv_a')).toEqual({ ...full(), rev: 1 })
    expect(await to.prefs()).toEqual({ showChecks: true })
  })

  it('a backup without conversations restores none', async () => {
    const from = createRepo(localRuntime().store)
    const json = await exportBackup(from)
    expect(JSON.parse(json).conversations).toBeUndefined()
    const to = createRepo(localRuntime().store)
    await to.chats.save(full())
    await importBackup(to, json)
    expect(await to.chats.list()).toEqual([])
  })
})
