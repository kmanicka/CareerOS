// The Bridge wording card and the Roles that fit card (PRD 6.2, 6.5). The fixed word map went in 2.5 (#506).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Message, Rec } from '../../model/types'
import { aConversation, aRecord, aSource } from '../../test/builders'
import { chatLog as log, openChat } from '../../test/screens/chat'
import type { MessageActions } from './actions'
import { BridgeCard, BridgeOfferCard, RolesCard } from './SkillCards'

afterEach(cleanup)

const ok = (id: string, text: string): Rec =>
  ({
    ...aRecord('achievement', { id, text, numbers: [] }),
    prov: { sourceId: 's', quote: text, review: 'confirmed' }
  }) as Rec
const ENGINEER = [
  aRecord('position', { id: 'p1', organization: 'Northwind Labs', title: 'Backend engineer', start: '2019' }),
  ok('a1', 'Cut p99 latency by 40% on the payments API'),
  ok('a2', 'Moved 30 services to Kubernetes')
]
const msg = { id: 'm1', at: '', from: 'coach', coach: 'career', blocks: [] } as Message
function actions(records: Rec[], over: Partial<MessageActions> = {}): MessageActions {
  return {
    records,
    byId: new Map(records.map((r) => [r.id, r])),
    busy: false,
    onFact: vi.fn(),
    onSaveBridge: vi.fn(async () => null),
    onDismissBridge: vi.fn(),
    onAimFor: vi.fn(async () => true),
    onDismissRoles: vi.fn(),
    ...over
  } as unknown as MessageActions
}

describe('the Bridge wording card', () => {
  it('offers no fixed word-list suggestions (#506): the person writes their own words, and saves them', () => {
    const a = actions(ENGINEER)
    render(<BridgeCard msg={msg} card={{ recordId: 'a1', gap: 'Platform' }} a={a} />)
    expect(screen.queryByRole('group', { name: 'Words the new field often uses' })).toBeNull()
    expect(screen.queryByText('Suggestion')).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: 'In your words' }), {
      target: { value: 'Cut p99 latency by 40% on the payments platform' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save as my words' }))
    expect(a.onSaveBridge).toHaveBeenCalledWith('m1', 'Cut p99 latency by 40% on the payments platform')
  })
  it('a stored card with a gap still renders under its gap; a role’s card has a title of its own', () => {
    const { rerender } = render(
      <BridgeCard msg={msg} card={{ recordId: 'a1', gap: 'Platform' }} a={actions(ENGINEER)} />
    )
    expect(screen.getByRole('group', { name: 'In your words, for Platform' })).toBeTruthy()
    rerender(<BridgeCard msg={msg} card={{ recordId: 'p1' }} a={actions(ENGINEER)} />)
    expect(screen.getByRole('group', { name: 'This role in your words' })).toBeTruthy()
    expect(screen.getAllByText(/Backend engineer at Northwind Labs/).length).toBeGreaterThan(0)
  })
})

describe('Roles that fit', () => {
  it('lists the person’s own titles with the roles behind them; Aim for this saves the title', async () => {
    const a = actions(ENGINEER)
    render(<RolesCard msg={msg} card={{}} a={a} />)
    const card = screen.getByRole('group', { name: 'Roles your facts point to' })
    expect(within(card).getByText(/titles from your own roles/)).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Aim for Backend engineer' }))
    await waitFor(() => expect(a.onAimFor).toHaveBeenCalledWith('m1', 'Backend engineer'))
  })
  it('Edit changes the title before aiming for it', async () => {
    const a = actions(ENGINEER)
    render(<RolesCard msg={msg} card={{}} a={a} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit the title Backend engineer' }))
    fireEvent.change(screen.getByLabelText('Role title'), { target: { value: 'Senior backend engineer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aim for Senior backend engineer' }))
    await waitFor(() => expect(a.onAimFor).toHaveBeenCalledWith('m1', 'Senior backend engineer'))
  })
  it('says what was picked or dismissed, and says plainly when there is nothing to suggest', () => {
    const { rerender } = render(<RolesCard msg={msg} card={{ picked: 'Backend engineer' }} a={actions(ENGINEER)} />)
    expect(screen.getByText(/You’re aiming for Backend engineer/)).toBeTruthy()
    rerender(<RolesCard msg={msg} card={{ dismissed: true }} a={actions(ENGINEER)} />)
    expect(screen.getByText(/^Dismissed/)).toBeTruthy()
    rerender(<RolesCard msg={msg} card={{}} a={actions([ok('x', 'Ran the chess club')])} />)
    expect(screen.getByText(/don’t point to a role title/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Dismiss these suggestions' })).toBeNull()
  })
})

// #296: the Bridge offer after Facts found. No longer offered in 2.5 (#506); still drawn where a conversation has it.
const fromCv = (r: Rec): Rec => ({ ...r, prov: { ...r.prov, sourceId: 'src_cv' } })
const ROLES = [
  aRecord('position', { id: 'p_new', organization: 'Lincoln High', title: 'English teacher', start: '2019-09' }),
  aRecord('position', { id: 'p_mid', organization: 'Oak School', title: 'Teaching assistant', start: '2016-09' }),
  aRecord('position', { id: 'p_old', organization: 'Library', title: 'Library aide', start: '2014-01' }),
  aRecord('position', { id: 'p_first', organization: 'Camp Pine', title: 'Counsellor', start: '2012-06' })
].map(fromCv)

describe('the Bridge offer', () => {
  it('lists up to three of the source’s roles, newest first, leaving out one with a plain-words title or your words', () => {
    const plain = { ...ROLES[1], plainTitle: 'Classroom support' } as Rec
    const worded = aRecord('achievement', { id: 'b1', text: 'Ran the library', bridgeOf: 'p_old', review: 'confirmed' })
    const a = actions([ROLES[0], plain, ...ROLES.slice(2), worded])
    render(<BridgeOfferCard msg={msg} card={{ sourceId: 'src_cv' }} a={a} />)
    const list = screen.getByRole('list', { name: 'Roles to describe in your own words' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual([
      expect.stringContaining('English teacher at Lincoln High'),
      expect.stringContaining('Counsellor at Camp Pine')
    ])
    expect(within(list).getAllByRole('button', { name: /^Say .* in your new field’s words$/ })).toHaveLength(2)
    expect(within(list).getAllByText('Say this in your new field’s words?')).toHaveLength(2)
  })
  it('names the role the person wants when they saved one, and shows three roles at most', () => {
    const a = actions(ROLES, { direction: { wants: 'Instructional designer', limits: '', skipped: false } })
    render(<BridgeOfferCard msg={msg} card={{ sourceId: 'src_cv' }} a={a} />)
    expect(screen.getAllByText('Say this in Instructional designer words?')).toHaveLength(3)
    expect(screen.queryByText(/Counsellor/)).toBeNull()
  })
  it('Not now folds it to one line', () => {
    const a = actions(ROLES, { onDismissBridgeOffer: vi.fn() })
    const { rerender } = render(<BridgeOfferCard msg={msg} card={{ sourceId: 'src_cv' }} a={a} />)
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(a.onDismissBridgeOffer).toHaveBeenCalledWith('m1')
    rerender(<BridgeOfferCard msg={msg} card={{ sourceId: 'src_cv', dismissed: true }} a={a} />)
    expect(screen.getByText(/^Not now\. You can describe any fact in your own words/)).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a role’s Your words card saves through the same check, and refuses a figure the role doesn’t have', async () => {
    const conv = aConversation({ id: 'conv_b' })
    conv.messages.push({
      id: 'm_offer',
      at: conv.createdAt,
      from: 'coach',
      coach: 'career',
      blocks: [{ kind: 'card', card: { type: 'bridge-offer', sourceId: 'src_cv' } }]
    })
    const { repo } = await openChat({
      id: 'conv_b',
      data: {
        records: [ROLES[0]],
        sources: [aSource({ id: 'src_cv', name: 'cv.pdf' })],
        conversations: [conv]
      }
    })
    fireEvent.click(
      await within(log()).findByRole('button', {
        name: 'Say English teacher at Lincoln High in your new field’s words'
      })
    )
    const card = (await within(log()).findByRole('group', { name: 'This role in your words' })) as HTMLElement
    const box = within(card).getByRole('textbox', { name: 'In your words' })
    // A figure the role doesn't have is refused by the profile's check, and nothing is saved.
    fireEvent.change(box, { target: { value: 'Trained 300 staff a year' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save as my words' }))
    expect(await within(card).findByRole('alert')).toBeTruthy()
    expect((await repo.records.all()).some((r) => r.kind === 'achievement' && r.bridgeOf)).toBe(false)

    fireEvent.change(box, { target: { value: 'Designed and delivered lessons for learners' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save as my words' }))
    await within(log()).findByText('Saved as your words. A resume tailored for these roles can use them.')
    expect((await repo.records.all()).find((r) => r.kind === 'achievement' && r.bridgeOf === 'p_new')).toMatchObject({
      text: 'Designed and delivered lessons for learners',
      positionId: 'p_new',
      prov: { review: 'confirmed' }
    })
    // Drawn live: the role now has your words, so the offer no longer lists it.
    expect(
      await within(log()).findByText('Every role from this resume has a plain-words title or your words now.')
    ).toBeTruthy()
  })
})
