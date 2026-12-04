// This week, the Networking coach's list (#526, PRD v2.5 7.5, docs/design/2.5/network.html states 1 and 9): code picks
// the steps, Claude orders them and says why by contact number only, Draft opens a template, Done logs it with Undo.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError } from '../../ai/errors'
import type { Contact, Interaction } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { NetworkScreen } from './index'
import { resetView } from './NetworkScreen'

afterEach(() => {
  cleanup()
  resetView()
})

// Thursday, December 3, 2026.
const TODAY = new Date(2026, 11, 3, 15, 0)
const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Stripe',
  role: 'Staff Engineer',
  how: 'Worked together',
  note: 'Owes me a coffee',
  tags: ['payments'],
  relationship: 'former-colleague',
  warmth: 'know-well',
  lastContact: '2026-11-20',
  addedAt: AT,
  updatedAt: AT
}
const MARCUS: Contact = {
  id: 'contact_marcus',
  name: 'Marcus Chen',
  company: 'Datadog',
  role: 'Engineering Manager',
  warmth: 'met-once',
  lastContact: '2026-11-19',
  addedAt: AT,
  updatedAt: AT
}
const MESSAGED: Interaction = {
  id: 'line_1',
  contactId: MARCUS.id,
  kind: 'messaged',
  date: '2026-11-19',
  note: 'Asked about the SRE team',
  addedAt: AT,
  updatedAt: AT
}
const JOB = aTarget({
  id: 'tgt_pay',
  company: 'Stripe',
  role: 'Senior Software Engineer, Payments',
  addedAt: '2026-11-25T00:00:00.000Z'
})
const REFERRAL = `referral:${PRIYA.id}:${JOB.id}`
const FOLLOW_UP = `follow-up:${MARCUS.id}`

async function open(ai?: unknown) {
  const rt = fakeRuntime(ai === undefined ? {} : { ai: { rankWeek: ai as never } })
  const repo = await seededRepo(rt, { targets: [JOB] })
  await repo.contacts.put(PRIYA)
  await repo.contacts.put(MARCUS)
  await repo.interactions.put(MESSAGED)
  const view = renderWithStore({ rt, repo }, ({ repo, rt }) => (
    <NetworkScreen repo={repo} rt={rt} today={() => TODAY} />
  ))
  const card = await screen.findByRole('group', { name: 'This week' })
  return { ...view, rt, card }
}

describe('This week', () => {
  it('shows Claude’s order and why, with names put back by code, and Claude sees none of them', async () => {
    const { card, rt } = await open({
      steps: [
        { key: REFERRAL, why: 'You know them well, and this job is one you saved.' },
        { key: FOLLOW_UP, why: 'Marcus may have missed it.' }
      ]
    })
    await within(card).findByText('You know them well, and this job is one you saved.')
    const items = within(within(card).getByRole('list')).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('.net-week-text')?.textContent)).toEqual([
      'Ask Priya Shah at Stripe for an introduction, or a conversation about the Senior Software Engineer, Payments role.',
      "Follow up with Marcus Chen at Datadog. You messaged on November 19 and haven't logged a reply."
    ])
    // A why that names someone is dropped.
    expect(within(card).queryByText('Marcus may have missed it.')).toBeNull()
    expect(within(items[0]).getByText('Ask for a referral')).toBeTruthy()
    expect(within(card).getByText('What did Claude see?')).toBeTruthy()
    expect(
      within(card).getByText(
        'Picked by CareerOS from your contacts and jobs. Claude put them in order and worded them, then code checked it.'
      )
    ).toBeTruthy()
    expect(
      within(items[0]).getByRole('link', { name: 'Draft a referral ask to Priya Shah' }).getAttribute('href')
    ).toBe('#/c/new?job=tgt_pay&then=referral')
    expect(within(items[1]).getByRole('link', { name: 'Draft a note to Marcus Chen' }).getAttribute('href')).toBe(
      '#/c/new?coach=networking&note=contact_marcus'
    )
    // The contacts privacy test: no name, note, company, role, tag or how they know them reaches Claude.
    const sent = rt.asked.rankWeek.join('\n')
    expect(sent).toContain(`[${REFERRAL}]`)
    expect(sent).toContain('relationship: former-colleague; warmth: know-well')
    expect(sent).not.toMatch(
      /Priya|Shah|Marcus|Chen|Stripe|Datadog|Staff|Engineering Manager|coffee|SRE|payments|Worked/
    )
  })

  it('without Claude, shows the steps in date order in CareerOS’s words, and says why', async () => {
    const { card } = await open(new AiError('unavailable', undefined, 'signed-out'))
    await within(card).findByText(
      "Claude isn't available because you’re not signed in to Claude. These are in date order, in CareerOS's own words."
    )
    const items = within(within(card).getByRole('list')).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('.tag')?.textContent)).toEqual(['Follow up', 'Ask for a referral'])
    expect(within(card).getByText('Written by CareerOS from your contacts and jobs.')).toBeTruthy()
    expect(within(card).queryByText('What did Claude see?')).toBeNull()
  })

  it('Done opens the log with what happened picked; the step becomes a logged line with Undo', async () => {
    const { card, repo } = await open(new AiError('failed'))
    await within(card).findByText('Written by CareerOS from your contacts and jobs.')
    fireEvent.click(within(card).getByRole('button', { name: 'Done: followed up with Marcus Chen' }))
    const drawer = await screen.findByRole('dialog', { name: 'Log an interaction with Marcus Chen' })
    expect((within(drawer).getByLabelText('Messaged') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save to the log' }))
    const undo = await within(card).findByRole('button', {
      name: 'Undo: Logged for Marcus Chen: Messaged, December 3'
    })
    expect(within(card).getByText('Logged for Marcus Chen: Messaged, December 3')).toBeTruthy()
    await waitFor(async () => expect(await repo.interactions.all()).toHaveLength(2))
    await waitFor(() => expect(document.activeElement).toBe(undo))
    fireEvent.click(undo)
    await within(card).findByRole('button', { name: 'Done: followed up with Marcus Chen' })
    await waitFor(async () => expect(await repo.interactions.all()).toHaveLength(1))
    expect((await repo.contacts.get(MARCUS.id))?.lastContact).toBe('2026-11-19')
  })

  it('says so calmly when nothing is left for this week', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {})
    await repo.contacts.put({ ...MARCUS, warmth: undefined })
    renderWithStore({ rt, repo }, ({ repo, rt }) => <NetworkScreen repo={repo} rt={rt} today={() => TODAY} />)
    const card = await screen.findByRole('group', { name: 'This week' })
    expect(within(card).getByText('Nothing else for this week. New steps come up as dates come round.')).toBeTruthy()
    expect(rt.prompts).toEqual([])
  })
})
