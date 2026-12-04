// A log entry from the person's own words (#525, PRD v2.5 7.2): "I had coffee with Priya today" offers the Log card,
// drawn live from the contact; Save to the log adds the line and updates Last contact; Not now saves nothing.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../App'
import { localDay } from '../../domain/days'
import type { Contact } from '../../model/types'
import { AT, fakeRuntime, seededRepo } from '../../test/builders'
import type { MessageActions } from './actions'
import { cardBlocks } from './claude'
import { InteractionCard } from './NetworkingCards'

const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Stripe',
  lastContact: '2026-10-02',
  note: 'Prefers email.',
  addedAt: AT,
  updatedAt: AT
}

beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})
afterEach(cleanup)

async function boot() {
  const rt = fakeRuntime({})
  const repo = await seededRepo(rt, {})
  await repo.setDirection({ wants: '', limits: '', skipped: true })
  await repo.contacts.put(PRIYA)
  location.hash = '#/c/new?coach=networking'
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('textbox', { name: 'Message' })
  return repo
}
const log = () => screen.getByRole('log', { name: 'Conversation' })
const type = (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Message' })
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}
const logCard = () =>
  within(log())
    .getAllByText('Log, from your words', { selector: '.ui-card-kind' })
    .at(-1)!
    .closest('.ui-card') as HTMLElement

describe('the Log card, from the person’s own words', () => {
  it('offers the entry, and Save to the log adds it and moves Last contact to today', async () => {
    const repo = await boot()
    const today = localDay(new Date())
    type('I had coffee with Priya today')
    const card = await waitFor(() => logCard())
    expect(within(log()).getByText(/Want to add that to your network log\?/)).toBeTruthy()
    expect(within(card).getByRole('heading', { name: 'Priya Shah' })).toBeTruthy()
    expect(card.textContent).toContain('Call or coffee,')
    expect(card.textContent).toContain('Notes are never sent to Claude.')
    expect(await repo.interactions.all()).toEqual([])

    fireEvent.click(within(card).getByRole('button', { name: 'Save to the log' }))
    await waitFor(async () => expect((await repo.contacts.get(PRIYA.id))?.lastContact).toBe(today))
    expect(await repo.interactions.all()).toMatchObject([{ contactId: PRIYA.id, kind: 'call', date: today }])
    const saved = await waitFor(() => within(logCard()).getByRole('heading', { name: 'Logged for Priya Shah' }))
    expect(saved).toBeTruthy()
    expect(within(logCard()).getByRole('link', { name: 'Open Priya’s page' }).getAttribute('href')).toBe(
      '#/network/contact_priya'
    )
  })

  it('Not now saves nothing', async () => {
    const repo = await boot()
    type('Messaged Priya on LinkedIn')
    const card = await waitFor(() => logCard())
    fireEvent.click(within(card).getByRole('button', { name: 'Not now' }))
    expect(await within(log()).findByText('Not logged. Nothing was saved.')).toBeTruthy()
    expect(await repo.interactions.all()).toEqual([])
    expect((await repo.contacts.get(PRIYA.id))?.lastContact).toBe('2026-10-02')
  })
})

describe('the card itself', () => {
  const show = (card: { lineId?: string; dismissed?: boolean }, contacts: Contact[] = [PRIYA]) => {
    const a = {
      contacts,
      busy: false,
      today: new Date(2026, 11, 3),
      onLogInteraction: vi.fn(async () => {}),
      onDismissInteraction: vi.fn()
    } as unknown as MessageActions
    render(
      <InteractionCard
        msg={{ id: 'm1' } as never}
        card={{ contactId: PRIYA.id, kind: 'thanks', date: '2026-12-02', ...card }}
        a={a}
      />
    )
    return a
  }

  it('says what happened and on which day, and never shows the contact’s private note', () => {
    const a = show({})
    expect(screen.getByText('Thank-you sent, December 2.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Prefers email.')
    fireEvent.click(screen.getByRole('button', { name: 'Save to the log' }))
    expect(a.onLogInteraction).toHaveBeenCalledWith('m1')
  })

  it('says so when the contact was removed', () => {
    show({}, [])
    expect(screen.getByText('This contact was removed, so there is nothing to log.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('from a Claude-written turn', () => {
  it('draws the card only when code reads the same contact again from the person’s own words', () => {
    const input = { records: [], tools: { contacts: [PRIYA], today: new Date(2026, 11, 3) } }
    const ref = { card: 'interaction', contactId: PRIYA.id, kind: 'call' }
    expect(cardBlocks([ref], input, 'Had coffee with Priya yesterday')).toEqual([
      { kind: 'card', card: { type: 'interaction', contactId: PRIYA.id, kind: 'call', date: '2026-12-02' } }
    ])
    expect(cardBlocks([{ ...ref, contactId: 'contact_other' }], input, 'Had coffee with Priya')).toEqual([])
    expect(cardBlocks([ref], input, 'Should I call Priya?')).toEqual([])
  })
})
