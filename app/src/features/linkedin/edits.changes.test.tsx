import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import { SAVE_FAILED } from '../../test/builders'
import { SNAP, fresh, row, setup, stored, stubClipboard, write } from '../../test/screens/linkedinEdits'
import { CHANGED, GONE } from './copy'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

let clipboard: ReturnType<typeof stubClipboard>
beforeEach(() => {
  clipboard = stubClipboard()
})

describe('when the LinkedIn text changes', () => {
  it('notes that the edits were written for older text, and offers Write again', async () => {
    const { mount, repo } = await setup()
    const first = mount()
    await write()
    first.unmount()
    await repo.meta.put('linkedin', { ...SNAP, about: 'A new About.', takenAt: '2026-11-20T00:00:00.000Z' })
    mount()
    expect(await screen.findByText(CHANGED)).toBeTruthy()
    expect(CHANGED).toBe('Your LinkedIn text has changed since these were written.')
    expect(screen.getByRole('button', { name: 'Write again' })).toBeTruthy()
  })
  it('does not save edits written for a snapshot that changed while Claude was writing', async () => {
    const holder: { repo?: Repo } = {}
    const { mount, repo } = await setup({
      reply: async () => {
        await holder.repo!.meta.put('linkedin', { ...SNAP, about: 'Changed.', takenAt: '2026-11-21T00:00:00.000Z' })
        return fresh()
      }
    })
    holder.repo = repo
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(CHANGED)).toBeTruthy()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Write again' })).toBeTruthy()
  })
  it('checks against the records as they are now, not as they were when Claude was asked', async () => {
    const holder: { repo?: Repo } = {}
    const { mount, repo } = await setup({
      reply: async () => {
        await holder.repo!.setReview('rec_ach_pricing', 'rejected')
        return fresh()
      }
    })
    holder.repo = repo
    mount()
    await write()
    expect((await stored(repo)).edits.map((e) => e.field)).toEqual(['headline']) // about and the position rested on the rejected achievement
    expect(screen.getByText(/2 edits Claude suggested were left out/)).toBeTruthy()
  })
})

describe('edits that stop being supported', () => {
  it('takes the Copy away from an edit whose record was rejected after it was written, and leaves the others', async () => {
    const { mount, repo } = await setup()
    const first = mount()
    await write()
    first.unmount()
    await repo.setReview('rec_ach_pricing', 'rejected')
    mount()
    await screen.findByRole('list', { name: 'LinkedIn edits' })
    expect(within(row('About')).getByText(GONE)).toBeTruthy()
    expect((within(row('About')).getByRole('button', { name: 'Copy: About' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(row('Headline')).queryByText(GONE)).toBeNull()
    expect(
      (within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }) as HTMLButtonElement).disabled
    ).toBe(false)
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    expect(clipboard.writeText).not.toHaveBeenCalled()
  })
})

describe('when something goes wrong', () => {
  it('says why when Claude is not available, saves nothing, and lets the person try again', async () => {
    const { mount, repo } = await setup({ reply: new AiError('unavailable') })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      false
    )
  })
  it('shows the save banner when the edits do not save, and the button works again', async () => {
    const { mount, repo } = await setup()
    const put = repo.meta.put
    repo.meta.put = async (id, doc) => {
      if (id === 'linkedinEdits') throw new Error('disk full')
      return put(id, doc)
    }
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      false
    )
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
  })
  it('shows a status line while Claude writes, and disables the button', async () => {
    let release: (v: unknown) => void = () => {}
    const { mount } = await setup({
      reply: () =>
        new Promise((r) => {
          release = r
        })
    })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      true
    )
    release(fresh())
    await screen.findByRole('list', { name: 'LinkedIn edits' })
  })
})

describe('nothing is written to LinkedIn', () => {
  it('writing, copying and confirming never read, open or touch a page', async () => {
    const { mount, rt } = await setup()
    const read = vi.spyOn(rt.browser, 'readPage')
    const tree = vi.spyOn(rt.browser, 'readTree')
    mount()
    await write()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'What this rests on' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(row('Headline')).queryByText('Confirm before using')).toBeNull())
    expect(read).not.toHaveBeenCalled()
    expect(tree).not.toHaveBeenCalled()
    expect(rt.opened).toEqual([])
    expect(screen.queryByRole('link')).toBeNull()
  })
})
