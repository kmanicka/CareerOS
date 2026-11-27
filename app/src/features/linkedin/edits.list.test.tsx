import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { SNAP, fresh, row, setup, stored, stubClipboard, write } from '../../test/screens/linkedinEdits'
import { CHANGED, COPY_FAILED, FOOTNOTE } from './copy'
import type { StoredEdits } from './edits'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

let clipboard: ReturnType<typeof stubClipboard>
beforeEach(() => {
  clipboard = stubClipboard()
})

describe('the list of edits', () => {
  it('shows each edit with the field in words, a redline of the current text against the proposed, and a Copy button', async () => {
    const { mount } = await setup()
    mount()
    await write()
    const items = within(screen.getByRole('list', { name: 'LinkedIn edits' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    const headline = row('Headline')
    const text = (sel: string) => [...headline.querySelectorAll(sel)].map((n) => n.textContent).join(' ')
    expect(text('del')).toContain('Monetization')
    expect(text('del')).toContain('Labs')
    expect(text('ins')).toContain('Pricing')
    expect(text('ins')).toContain('packaging')
    expect(within(row('About')).getByRole('button', { name: 'Copy: About' })).toBeTruthy()
    expect(
      within(row('Senior Product Manager, Monetization at Northwind Labs')).getByRole('button', {
        name: 'Copy: Senior Product Manager, Monetization at Northwind Labs'
      })
    ).toBeTruthy()
  })
  it('says what each edit rests on, with review state, on request', async () => {
    const { mount } = await setup()
    mount()
    await write()
    const r = row('About')
    expect(within(r).queryByText(/Position: /)).toBeNull()
    fireEvent.click(within(r).getByRole('button', { name: 'What this rests on' }))
    const basis = within(r).getByRole('list', { name: 'What this rests on' })
    expect(within(basis).getByText(/Position: Senior Product Manager, Monetization/)).toBeTruthy()
    expect(within(basis).getAllByText('Not confirmed yet')).toHaveLength(2)
  })
  it('marks an edit "Confirm before using" while any record it rests on is not confirmed, and Confirm clears it', async () => {
    const { mount, repo } = await setup()
    mount()
    await write()
    expect(within(row('Headline')).getByText('Confirm before using')).toBeTruthy()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'What this rests on' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(row('Headline')).queryByText('Confirm before using')).toBeNull())
    expect((await repo.records.get('rec_pos_senior'))!.prov.review).toBe('confirmed')
    expect(within(row('About')).getByText('Confirm before using')).toBeTruthy() // still rests on the pricing achievement
  })
  it('has no mark on an edit that rests only on confirmed records', async () => {
    const records = RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' as const } }))
    const { mount } = await setup({ records })
    mount()
    await write()
    expect(screen.queryByText('Confirm before using')).toBeNull()
  })
  it('puts the line about applying to LinkedIn under the list', async () => {
    const { mount } = await setup()
    mount()
    await write()
    expect(FOOTNOTE).toBe('Applying these to LinkedIn for you is coming in an update.')
    const list = screen.getByRole('list', { name: 'LinkedIn edits' })
    const note = screen.getByText(FOOTNOTE)
    expect(list.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('saves the edits so they are still there after a reload, with no new call', async () => {
    const { mount, repo, prompts } = await setup()
    const first = mount()
    await write()
    const doc = await stored(repo)
    expect(doc).toMatchObject({ takenAt: SNAP.takenAt })
    expect(doc.edits.map((e) => e.field)).toEqual(['headline', 'about', 'position:rec_pos_senior'])
    expect(Date.parse(doc.createdAt)).not.toBeNaN()
    first.unmount()
    mount()
    expect(await screen.findByRole('list', { name: 'LinkedIn edits' })).toBeTruthy()
    expect(prompts).toHaveLength(1)
    expect(screen.queryByText(CHANGED)).toBeNull()
  })
  it('"Write again" replaces the saved edits', async () => {
    let n = 0
    const { mount, repo } = await setup({
      reply: () => {
        n++
        return n === 1
          ? fresh()
          : { edits: [{ field: 'headline', proposed: 'Senior Product Manager | SQL', restsOn: ['rec_pos_senior'] }] }
      }
    })
    mount()
    await write()
    fireEvent.click(screen.getByRole('button', { name: 'Write again' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'About' })).toBeNull())
    expect((await stored(repo)).edits).toEqual([
      { field: 'headline', proposed: 'Senior Product Manager | SQL', restsOn: ['rec_pos_senior'] }
    ])
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('li-edit'))).toHaveLength(1)
  })
  it('shows only what passes the check, and says how many Claude suggested that the profile does not support', async () => {
    const a = fresh()
    a.edits.push({
      field: 'position:rec_pos_dash',
      proposed: 'Shipped dashboards in Tableau and cut tickets by 40%.',
      restsOn: ['rec_ach_dash']
    })
    a.edits[1].proposed = 'I added $9M ARR in two quarters.'
    const { mount, repo } = await setup({ reply: a })
    mount()
    await write()
    expect(screen.queryByRole('heading', { name: 'About' })).toBeNull()
    expect((await stored(repo)).edits).toHaveLength(2)
    expect(
      screen.getByText(/2 edits Claude suggested were left out because your profile doesn't support them/)
    ).toBeTruthy()
  })
  it('says so when nothing passed', async () => {
    const { mount, repo } = await setup({
      reply: {
        edits: [{ field: 'headline', proposed: 'Senior Product Manager at Globex', restsOn: ['rec_pos_senior'] }]
      }
    })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(
      await screen.findByText(/1 edit Claude suggested was left out because your profile doesn't support it/)
    ).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
    expect((await repo.meta.get<StoredEdits>('linkedinEdits'))!.edits).toEqual([])
  })
})

describe('Copy', () => {
  it('writes the proposed text to the clipboard, then shows "Copied" for a moment', async () => {
    const { mount } = await setup()
    mount()
    await write()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act_(async () => {
      fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    })
    expect(clipboard.writeText).toHaveBeenCalledWith('Senior Product Manager | Pricing and packaging | SQL')
    expect(within(row('Headline')).getByRole('button', { name: 'Copied: Headline' }).textContent).toBe('Copied')
    await act_(async () => {
      vi.advanceTimersByTime(3000)
    })
    expect(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }).textContent).toBe('Copy')
  })
  it('copies exactly the proposed text of each edit', async () => {
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(1))
    expect(clipboard.writeText.mock.calls[0][0]).toBe(fresh().edits[1].proposed)
  })
  it('says it did not work and shows the text to select when the clipboard refuses', async () => {
    clipboard.writeText.mockRejectedValue(new Error('denied'))
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    expect(await within(row('Headline')).findByText(COPY_FAILED)).toBeTruthy()
    expect(COPY_FAILED).toBe("Copy didn't work. Select the text and copy it yourself.")
    const box = within(row('Headline')).getByRole('textbox', { name: 'Proposed headline text' }) as HTMLTextAreaElement
    expect(box.readOnly).toBe(true)
    expect(box.value).toBe('Senior Product Manager | Pricing and packaging | SQL')
    expect(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }).textContent).toBe('Copy')
  })
  it('says the same when there is no clipboard at all', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    expect(await within(row('About')).findByText(COPY_FAILED)).toBeTruthy()
  })
})

async function act_(fn: () => Promise<void>) {
  const { act } = await import('react')
  await act(fn)
}
