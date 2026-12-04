import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from './App'
import { createRepo, type Repo } from './model/repo'
import { localRuntime } from './runtime/local'
import { aCoachMessage, aConversation, aRecord, aSource } from './test/builders'

const width = window.innerWidth
afterEach(() => {
  cleanup()
  window.innerWidth = width
})
beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})

const role = aRecord('position', {
  id: 'rec_role',
  organization: 'Northwind',
  title: 'Analyst',
  review: 'unreviewed',
  prov: { sourceId: 'src_1', quote: 'Analyst, Northwind' }
})

async function boot(fill?: (repo: Repo) => Promise<void>) {
  const rt = localRuntime()
  const repo = createRepo(rt.store)
  await repo.sources.put(aSource({ id: 'src_1', name: 'resume.pdf', text: 'Analyst, Northwind' }))
  await repo.records.put(role)
  await repo.setDirection({ wants: '', limits: '', skipped: true })
  if (fill) await fill(repo)
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('navigation', { name: 'Main' })
  return { rt, repo }
}

describe('the rail', () => {
  it('lists conversations under Topics and Jobs, most recent first, and marks the one shown', async () => {
    location.hash = '#/c/c_new'
    await boot(async (r) => {
      const at = (d: string) => `2026-11-${d}T00:00:00.000Z`
      await r.chats.save(aConversation({ id: 'c_old', title: 'Old topic', updatedAt: at('01') }))
      await r.chats.save(aConversation({ id: 'c_new', title: 'New topic', coach: 'skill', updatedAt: at('05') }))
      await r.chats.save(
        aConversation({
          id: 'c_job',
          title: 'Acme · Analyst',
          topic: { kind: 'job', targetId: 't1' },
          updatedAt: at('03')
        })
      )
    })
    const convs = screen.getByRole('navigation', { name: 'Conversations' })
    const headings = within(convs)
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
    expect(headings).toEqual(['Topics', 'Jobs'])
    const links = within(convs).getAllByRole('link')
    // The avatar's initial is decorative (aria-hidden); the title and the coach name are the text.
    expect(links.map((l) => l.textContent)).toEqual([
      'SNew topicSkill coach',
      'COld topicCareer coach',
      'CAcme · AnalystCareer coach'
    ])
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['#/c/c_new', '#/c/c_old', '#/c/c_job'])
    expect(links[0].getAttribute('aria-current')).toBe('page')
    expect(links[1].getAttribute('aria-current')).toBeNull()
  })

  it('shows no conversation list before there are any', async () => {
    await boot()
    expect(screen.queryByRole('navigation', { name: 'Conversations' })).toBeNull()
  })

  it('New conversation opens a new one, and the rail lists it once it is saved', async () => {
    await boot()
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    await waitFor(() => expect(location.hash).toBe('#/c/new'))
    const box = await screen.findByRole('textbox', { name: 'Message' })
    fireEvent.change(box, { target: { value: 'Where do I start?' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(location.hash).toMatch(/^#\/c\/conv_/))
    const convs = await screen.findByRole('navigation', { name: 'Conversations' }, { timeout: 3000 })
    const link = within(convs).getByRole('link', { name: /Where do I start\?/ })
    expect(link.getAttribute('aria-current')).toBe('page')
    // The screen kept its place: the answer is there after the address changed.
    expect(await screen.findByText(/these steps work here by hand/)).toBeTruthy()
  })
})

describe('the canvas', () => {
  it('opens a fact from a chip, shows its quote and source, confirms it, and returns focus on close', async () => {
    location.hash = '#/c/c1'
    const { repo } = await boot(async (r) => {
      await r.chats.save(
        aConversation({
          id: 'c1',
          messages: [
            {
              ...aCoachMessage([], 'm1'),
              blocks: [
                {
                  kind: 'sentences',
                  items: [{ text: 'Your facts include your role as Analyst at Northwind.', facts: ['rec_role'] }],
                  leftOut: [],
                  checkedAgainst: ['rec_role']
                }
              ]
            }
          ]
        })
      )
    })
    const chip = await screen.findByRole('button', { name: /^Fact: Analyst at Northwind · waiting for your OK/ })
    chip.focus()
    fireEvent.click(chip)
    const panel = await screen.findByRole('complementary', { name: 'Fact' })
    expect(within(panel).getByText('Analyst, Northwind')).toBeTruthy()
    expect(within(panel).getByText('From resume.pdf')).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm Analyst at Northwind' }))
    await waitFor(async () => expect((await repo.records.get('rec_role'))?.prov.review).toBe('confirmed'))
    // Every chip that cites the fact follows the record.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Fact: Analyst at Northwind\. Confirmed/ })).toBeTruthy()
    )
    fireEvent.click(within(panel).getByRole('button', { name: 'Close Details' }))
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Fact' })).toBeNull())
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Fact: Analyst at Northwind/ }))
    )
  })

  it('is a modal dialog over the page below 1200px, and Escape closes it', async () => {
    window.innerWidth = 900
    location.hash = '#/c/c1'
    await boot(async (r) => {
      await r.chats.save(aConversation({ id: 'c1', messages: [aCoachMessage(['Hello.'], 'm1')] }))
    })
    const info = await screen.findByRole('button', { name: 'About the Career coach' })
    info.focus()
    fireEvent.click(info)
    const dialog = await screen.findByRole('dialog', { name: 'Career coach' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByText(/isn't a person\./)).toBeTruthy()
    // The page behind the dialog is inert, so Tab and a screen reader's cursor stay in it.
    expect(document.querySelector('.ui-shell-main')!.hasAttribute('inert')).toBe(true)
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Career coach' })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(info))
  })
})

describe('landmarks', () => {
  it('has exactly one main landmark on every page, the chat included', async () => {
    location.hash = '#/settings'
    await boot()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(screen.getAllByRole('main')).toHaveLength(1)
    act(() => {
      location.hash = '#/c/new'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await screen.findByRole('log', { name: 'Conversation' })
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })
})

describe('on a phone', () => {
  it('has a bottom bar with Today, Jobs, Network, Learn and More, marking the page shown', async () => {
    window.innerWidth = 500
    await boot()
    const bar = screen.getByRole('navigation', { name: 'Main sections' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((l) => l.textContent)
    ).toEqual(['Today', 'Jobs', 'Network', 'Learn'])
    expect(within(bar).getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBe('page')
    // The top bar: the menu button, then the name.
    expect(screen.getByRole('button', { name: 'Open conversations' }).nextElementSibling?.textContent).toBe('CareerOS')
    const more = within(bar).getByRole('button', { name: 'More' })
    expect(more.getAttribute('aria-haspopup')).toBe('menu')
    expect(more.getAttribute('aria-expanded')).toBe('false')
  })

  it('More opens a menu of Coaches, Profile and Settings; picking one opens it and marks More', async () => {
    window.innerWidth = 500
    await boot()
    const bar = screen.getByRole('navigation', { name: 'Main sections' })
    fireEvent.click(within(bar).getByRole('button', { name: 'More' }))
    const menu = within(bar).getByRole('menu')
    const items = within(menu).getAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['Coaches', 'Profile', 'Settings'])
    expect(document.activeElement).toBe(items[0])
    fireEvent.click(items[0])
    expect(await screen.findByRole('heading', { level: 1, name: 'Coaches' })).toBeTruthy()
    const more = within(bar).getByRole('button', { name: 'More, showing Coaches' })
    expect(more.classList.contains('is-current')).toBe(true)
    expect(within(bar).getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBeNull()
    fireEvent.click(more)
    expect(within(bar).getByRole('menuitem', { name: 'Coaches' }).getAttribute('aria-current')).toBe('page')
    fireEvent.keyDown(within(bar).getByRole('menu'), { key: 'Escape' })
    expect(within(bar).queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(more)
  })

  it('hides the rail behind a menu button, and picking a page closes it', async () => {
    window.innerWidth = 500
    await boot()
    const menu = screen.getByRole('button', { name: 'Open conversations' })
    const rail = document.querySelector('.ui-shell-rail') as HTMLElement
    expect(rail.hasAttribute('inert')).toBe(true)
    fireEvent.click(menu)
    expect(screen.getByRole('dialog', { name: 'Conversations and pages' })).toBe(rail)
    fireEvent.click(within(rail).getByRole('link', { name: 'Profile' }))
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(rail.hasAttribute('inert')).toBe(true)
  })
})

describe('From Claude beside Today (#533)', () => {
  const note = (id: string) => ({
    id,
    kind: 'note' as const,
    at: new Date().toISOString(),
    via: 'chat' as const,
    text: 'A short note works best.'
  })

  it('counts the checked items not yet accepted, and none that failed', async () => {
    window.innerWidth = 500
    await boot(async (r) => {
      await r.inbox.put(note('n_1'))
      await r.inbox.put(note('n_2'))
      await r.inbox.put({ ...note('n_3'), accepted: { at: new Date().toISOString() } })
      await r.inbox.put({ ...note('n_4'), text: 'Apply at http://evil.example now.' })
    })
    const bar = screen.getByRole('navigation', { name: 'Main sections' })
    await waitFor(() => expect(within(bar).getByRole('link', { name: 'Today, 2 new from Claude' })).toBeTruthy())
  })

  it('says each change of the count politely, after Dismiss on Today (#534)', async () => {
    location.hash = '#/today'
    await boot(async (r) => {
      await r.inbox.put(note('n_1'))
      await r.inbox.put(note('n_2'))
    })
    const today = screen.getByRole('navigation', { name: 'Main' })
    await waitFor(() => expect(within(today).getByRole('link', { name: 'Today, 2 new from Claude' })).toBeTruthy())
    const from = await screen.findByRole('region', { name: 'From Claude' })
    fireEvent.click(within(from).getAllByRole('button', { name: /^Dismiss/ })[0])
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe('1 new from Claude'))
    fireEvent.click(within(from).getByRole('button', { name: /^Keep/ }))
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe('Nothing new from Claude'))
  })

  it('counts nothing on a break', async () => {
    window.innerWidth = 500
    await boot(async (r) => {
      await r.inbox.put(note('n_1'))
      await r.setPrefs({ breakUntil: 'open' })
    })
    const bar = screen.getByRole('navigation', { name: 'Main sections' })
    // The rail's data is read again after start-up; the count would show by then.
    await act(() => new Promise((r) => setTimeout(r, 300)))
    expect(within(bar).getByRole('link', { name: 'Today' })).toBeTruthy()
  })
})
