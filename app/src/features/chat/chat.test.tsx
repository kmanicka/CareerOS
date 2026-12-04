import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import readResumeJordan from '../../../fixtures/ai/readResume.jordan.json'
import { aConversation, aCoachMessage, aRecord, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { chatLog, openChat } from '../../test/screens/chat'
import { ChatScreen } from './ChatScreen'
import { createChatStore } from './chatStore'
import { deleteConversation, restoreConversation } from '../../domain/conversations'
import type { CoachEngine } from './engine'
import { guidedEngine } from './engine'
import { CAREER_HELLO, CHIP_HELP, BY_HAND, SAW_LINK, TAGS_EXPLAINED, notAPerson } from './copy'

const resume = readFileSync(join(__dirname, '../../../fixtures/jordan/resume.txt'), 'utf8')

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/c/new'
})

const open = openChat
const log = chatLog

describe('a new conversation', () => {
  it('shows the coach, what it does and three starter prompts, and saves nothing yet', async () => {
    const { repo } = await open()
    expect(screen.getByRole('heading', { level: 1, name: 'New conversation' })).toBeTruthy()
    expect(within(log()).getByText(CAREER_HELLO)).toBeTruthy()
    const starters = within(screen.getByRole('group', { name: 'Suggestions' })).getAllByRole('button')
    expect(starters.map((b) => b.textContent)).toEqual(['Add my resume', 'Look at a job', 'What can you do?'])
    expect(log().getAttribute('aria-live')).toBe('polite')
    expect(await repo.chats.list()).toEqual([])
  })

  it('sends on Enter, not on Shift+Enter, saves the conversation and moves the address to it', async () => {
    const { repo, box } = await open()
    fireEvent.change(box(), { target: { value: 'Should I take the offer?' } })
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
    expect(await repo.chats.list()).toEqual([])
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(await within(log()).findByText(BY_HAND)).toBeTruthy()
    expect(within(log()).getByText('Should I take the offer?')).toBeTruthy()
    expect((box() as HTMLTextAreaElement).value).toBe('')
    const [head] = await repo.chats.list()
    expect(head.title).toBe('Should I take the offer?')
    expect(location.hash).toBe(`#/c/${head.id}`)
    const conv = await repo.chats.get(head.id)
    expect(conv?.messages.map((m) => m.from)).toEqual(['coach', 'person', 'coach'])
    expect(conv?.messages[1].blocks).toEqual([{ kind: 'words', text: 'Should I take the offer?' }])
  })

  it('a starter prompt is sent as the person’s message and answered', async () => {
    const { repo } = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Look at a job' }))
    expect(await within(log()).findByText(/Paste the job's link/)).toBeTruthy()
    expect((await repo.chats.list())[0].title).toBe('Look at a job')
    expect(screen.queryByRole('group', { name: 'Suggestions' })).toBeNull()
  })
})

describe('pasting', () => {
  it('shows a pasted link as material, offers replies, and locks them after a pick', async () => {
    const { repo, box } = await open()
    const url = 'https://acme.example/jobs/4821'
    fireEvent.paste(box(), { clipboardData: { getData: () => url } })
    fireEvent.change(box(), { target: { value: url } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(await within(log()).findByText(SAW_LINK)).toBeTruthy()
    expect(within(log()).getByText('Pasted link · read only if you choose')).toBeTruthy()
    // The group is named after the question it answers.
    const group = screen.getByRole('group', { name: SAW_LINK })
    const read = within(group).getByRole('button', { name: 'Read this job' })
    fireEvent.click(read)
    await waitFor(() => expect(read.getAttribute('aria-pressed')).toBe('true'))
    for (const b of within(group).getAllByRole('button')) expect(b.getAttribute('aria-disabled')).toBe('true')
    // The job is read as Jobs reads it; with no browser here, it says so in Jobs' own words.
    expect(await within(log()).findByText(/Reading links works when CareerOS is open/)).toBeTruthy()
    fireEvent.click(within(group).getByRole('button', { name: 'Just talk about it' }))
    const [head] = await repo.chats.list()
    const conv = await repo.chats.get(head.id)
    const replies = conv!.messages.flatMap((m) => m.blocks).filter((b) => b.kind === 'replies')
    expect(replies[0]).toMatchObject({ picked: 'read-job' })
    expect(conv!.messages.filter((m) => m.from === 'coach')).toHaveLength(3)
  })

  it('reads a pasted resume into the profile only when asked, through the resume path', async () => {
    const { repo, box } = await open({ ai: { readResume: readResumeJordan } })
    fireEvent.paste(box(), { clipboardData: { getData: () => resume } })
    fireEvent.change(box(), { target: { value: resume } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    const add = await screen.findByRole('button', { name: 'Add this to my profile' })
    expect(await repo.records.all()).toEqual([])
    fireEvent.click(add)
    expect(await screen.findByText('Facts found', {}, { timeout: 3000 })).toBeTruthy()
    const records = await repo.records.all()
    expect(records.length).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: `${records.length - 1} facts, ${records.length - 1} waiting for you`
      })
    ).toBeTruthy()
  })
})

describe('facts, checks and coaches', () => {
  const role = aRecord('position', {
    id: 'rec_role',
    organization: 'Northwind',
    title: 'Analyst',
    review: 'unreviewed'
  })

  it('draws a chip from the live record, and opens the fact in the canvas', async () => {
    const { opened } = await open({ data: { records: [role] } })
    const chip = within(log()).getByRole('button', { name: /^Fact: Analyst at Northwind · waiting for your OK/ })
    expect(chip.textContent).toContain('waiting for your OK')
    // #461: a short name, what pressing does as its description, and one line on what the tags are.
    expect(chip.getAttribute('aria-label')).toBeNull()
    expect(document.getElementById(chip.getAttribute('aria-describedby') ?? '')?.textContent).toBe(CHIP_HELP)
    expect(within(log()).getAllByText(TAGS_EXPLAINED)).toHaveLength(1)
    fireEvent.click(chip)
    expect(opened).toEqual([{ kind: 'fact', id: 'rec_role' }])
    expect(await screen.findByText('Fact rec_role')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Checked against 1 of your facts, 1 needs your OK' }))
    expect(opened[1]).toMatchObject({ kind: 'panel', title: 'How this was checked' })
  })

  it('opens the coach info panel, which says it is Claude and not a person', async () => {
    await open()
    fireEvent.click(within(log()).getByRole('button', { name: 'About the Career coach' }))
    expect(await screen.findByText(notAPerson('Career coach'))).toBeTruthy()
  })

  it('Show checks is off by default, turns the gutter on, and is remembered', async () => {
    const { repo, remount } = await open()
    const chat = () => document.querySelector('.chat')!
    expect(chat().getAttribute('data-checks')).toBe('off')
    fireEvent.click(screen.getByRole('switch', { name: 'Show checks' }))
    expect(chat().getAttribute('data-checks')).toBe('on')
    await waitFor(async () => expect(await repo.prefs()).toEqual({ showChecks: true }))
    remount()
    await screen.findByRole('log')
    await waitFor(() => expect(chat().getAttribute('data-checks')).toBe('on'))
    expect((screen.getByRole('switch', { name: 'Show checks' }) as HTMLInputElement).checked).toBe(true)
  })

  it('has no coach picker in 2.0: one coach covers it all, and a Skill coach conversation from before still shows (#201)', async () => {
    const conv = aConversation({ id: 'conv_s', messages: [aCoachMessage([CAREER_HELLO], 'm1')] })
    await open({ id: 'conv_s', data: { conversations: [conv] } })
    await within(log()).findByText(CAREER_HELLO)
    expect(screen.queryByRole('button', { name: /Career coach/, expanded: false })).toBeNull()
    expect(screen.queryByRole('menu', { name: 'Send to' })).toBeNull()
  })

  it('typing @ is just a character: there is one coach in 2.0, so no coach list opens (#198)', async () => {
    const { box } = await open()
    fireEvent.change(box(), { target: { value: '@' } })
    expect(screen.queryByRole('menu', { name: 'Send to' })).toBeNull()
    expect((box() as HTMLTextAreaElement).value).toBe('@')
  })

  it('shows the sensitive-content line while the person types about a visa, and the keys hint otherwise', async () => {
    const { box } = await open()
    expect(screen.getByText('Enter to send · Shift+Enter for a new line')).toBeTruthy()
    fireEvent.change(box(), { target: { value: 'I will need a visa to work there' } })
    expect(
      screen.getByText(
        'What you type here is sent to Claude only if you have it read as a job or a resume. Deal-breaker answers never are.'
      )
    ).toBeTruthy()
  })

  it('says so when the address names a conversation that is not stored', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt)
    renderWithStore({ rt, repo }, (s) => <ChatScreen repo={s.repo} rt={s.rt} id="conv_gone" />)
    expect(await screen.findByText("This conversation isn't here any more.")).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start a new conversation' })).toBeTruthy()
  })

  it('renames a conversation', async () => {
    const conv = aConversation({ id: 'conv_r', messages: [aCoachMessage([CAREER_HELLO], 'm1')] })
    const { repo } = await open({ id: 'conv_r', data: { conversations: [conv] } })
    // Rename is in the header's menu (it was a pencil button before the menu held Delete too).
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Conversation name'), { target: { value: 'My search' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My search' })).toBeTruthy()
    expect((await repo.chats.get('conv_r'))?.titleBy).toBe('person')
  })
})

describe('the claim check before storing', () => {
  it('stores only sentences that pass, and the rule a dropped one failed', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {
      records: [aRecord('position', { id: 'rec_p', organization: 'Northwind', title: 'Analyst' })]
    })
    const engine: CoachEngine = {
      ...guidedEngine,
      answer: () => ({
        kind: 'say',
        blocks: [
          {
            kind: 'sentences',
            items: [
              { text: 'You were an Analyst at Northwind.', facts: ['rec_p'] },
              { text: 'You grew revenue 300% at Northwind.', facts: ['rec_p'] }
            ],
            leftOut: [],
            checkedAgainst: []
          }
        ]
      })
    }
    const store = createChatStore(repo, rt, { id: null, coach: 'career', engine })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'hello' }])
    const conv = await repo.chats.get(store.getState().conv!.id)
    const last = conv!.messages.at(-1)!
    expect(last.blocks).toEqual([
      {
        kind: 'sentences',
        items: [{ text: 'You were an Analyst at Northwind.', facts: ['rec_p'] }],
        leftOut: [{ rule: 'number-not-in-records' }],
        checkedAgainst: ['rec_p']
      }
    ])
    expect(JSON.stringify(conv)).not.toContain('300%')
  })

  it('refuses to start a conversation past the limit, and says so', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {
      conversations: Array.from({ length: 200 }, (_, i) => aConversation({ id: `c${i}` }))
    })
    const store = createChatStore(repo, rt, { id: null, coach: 'career' })
    await store.getState().load()
    expect(await store.getState().send([{ kind: 'words', text: 'hello' }])).toBe(false)
    expect(store.getState().notice).toMatch(/200 conversations/)
    expect(await repo.chats.list()).toHaveLength(200)
  })
})

describe('a conversation deleted while its store is still working', () => {
  it('is not saved again by that work, and saves again once Undo puts it back', async () => {
    const rt = fakeRuntime()
    const conv = aConversation({ id: 'conv_busy', messages: [aCoachMessage([CAREER_HELLO], 'm1')] })
    const repo = await seededRepo(rt, { conversations: [conv] })
    const store = createChatStore(repo, rt, { id: 'conv_busy', coach: 'career' })
    await store.getState().load()
    const d = (await deleteConversation(repo, 'conv_busy'))!
    // What the coach's work would save next: a message, a rename.
    expect(await store.getState().send([{ kind: 'words', text: 'Still here?' }])).toBe(false)
    expect(await store.getState().rename('Back')).toBe(false)
    expect(await repo.chats.list()).toEqual([])
    await restoreConversation(repo, d)
    expect(await store.getState().rename('Back')).toBe(true)
    expect((await repo.chats.get('conv_busy'))?.title).toBe('Back')
  })
})
