import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { extractText } from '../../ingest/extractText'
import type { Rec } from '../../model/types'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { aRecord } from '../../test/builders'
import { asBlob, fresh, setup, write } from '../../test/screens/resume'

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('the resume panel', () => {
  describe('download', () => {
    const open = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Download' }))
      return screen.findByRole('dialog')
    }
    it('counts the lines that need confirming and offers both formats', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const dlg = await open()
      // summary (pricing, unreviewed), senior, dash, stakeholder, MBA, CPO, and the headings of the two unreviewed positions
      expect(within(dlg).getByText('8 lines need confirming before you send this')).toBeTruthy()
      expect(within(dlg).getByRole('button', { name: 'Download Word' })).toBeTruthy()
      expect(within(dlg).getByRole('button', { name: 'Download PDF' })).toBeTruthy()
    })
    it('marks the headings of unreviewed positions and an unreviewed header on screen', async () => {
      const { mount } = await setup({
        records: RESUME_RECORDS.map((r) =>
          r.kind === 'person' ? { ...r, prov: { ...r.prov, review: 'unreviewed' as const } } : r
        )
      })
      mount()
      await write()
      const senior = screen.getByRole('heading', {
        level: 4,
        name: /Senior Product Manager, Monetization/
      }).parentElement!
      expect(within(senior).getByText('Confirm before sending')).toBeTruthy()
      const growth = screen.getByRole('heading', { level: 4, name: /Product Manager, Growth/ }).parentElement!
      expect(within(growth).queryByText('Confirm before sending')).toBeNull()
      expect(screen.getByText("Your name and contact details aren't confirmed yet.")).toBeTruthy()
      expect(within(await open()).getByText('9 lines need confirming before you send this')).toBeTruthy()
    })
    it('says nothing about confirming when nothing is left to confirm', async () => {
      const { mount } = await setup({
        records: RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' as const } }))
      })
      mount()
      await write()
      const dlg = await open()
      expect(within(dlg).queryByText(/need confirming/)).toBeNull()
    })
    it('says "1 line needs" for one', async () => {
      const { mount } = await setup({
        records: RESUME_RECORDS.map((r) => ({
          ...r,
          prov: { ...r.prov, review: r.id === 'rec_cred_cpo' ? ('unreviewed' as const) : ('confirmed' as const) }
        }))
      })
      mount()
      await write()
      expect(within(await open()).getByText('1 line needs confirming before you send this')).toBeTruthy()
    })
    it('saves a Word file named for the person and the company', async () => {
      const { mount, rt } = await setup()
      mount()
      await write()
      fireEvent.click(within(await open()).getByRole('button', { name: 'Download Word' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
      expect(rt.saved[0].filename).toBe('Jordan-Rivera-Acme-resume.docx')
      const r = await extractText(new File([asBlob(rt.saved[0].data)], 'x.docx'))
      if (!r.ok) throw new Error('unreadable')
      expect(r.text).toContain('Raised trial-to-active conversion from 31% to 37% across 14 experiments')
    })
    it('saves a PDF with the right name and the same lines', async () => {
      const { mount, rt } = await setup()
      mount()
      await write()
      fireEvent.click(within(await open()).getByRole('button', { name: 'Download PDF' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
      expect(rt.saved[0].filename).toBe('Jordan-Rivera-Acme-resume.pdf')
      const r = await extractText(new File([asBlob(rt.saved[0].data)], 'x.pdf'))
      if (!r.ok) throw new Error('unreadable')
      expect(r.text.replace(/\s+/g, ' ')).toContain(
        'Shipped self-serve dashboards and cut analyst ticket volume by 40% within a quarter of launch.'
      )
    })
    it('says so when the download does not start, and lets the person try again', async () => {
      const { mount, rt } = await setup()
      rt.files.save = async () => false
      mount()
      await write()
      const dlg = await open()
      fireEvent.click(within(dlg).getByRole('button', { name: 'Download Word' }))
      expect(await within(dlg).findByText("The download didn't start. Try again.")).toBeTruthy()
      rt.files.save = async () => true
      fireEvent.click(within(dlg).getByRole('button', { name: 'Download Word' }))
      await waitFor(() => expect(within(dlg).queryByText("The download didn't start. Try again.")).toBeNull())
    })
    it('says a name the PDF cannot write, and still downloads Word', async () => {
      const records = RESUME_RECORDS.map((r) => (r.kind === 'person' ? { ...r, name: 'Nguyễn Văn 王' } : r))
      const { mount, rt } = await setup({ records })
      mount()
      await write()
      const dlg = await open()
      fireEvent.click(within(dlg).getByRole('button', { name: 'Download PDF' }))
      expect(
        await within(dlg).findByText("PDF can't show some characters in your name. Download Word instead.")
      ).toBeTruthy()
      expect(rt.saved).toHaveLength(0)
      fireEvent.click(within(dlg).getByRole('button', { name: 'Download Word' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
      expect(rt.saved[0].filename).toBe('Nguy-n-V-n-Acme-resume.docx')
    })
    it('warns when the PDF runs over two pages, and still allows the download', async () => {
      const a = fresh()
      const records: Rec[] = [...RESUME_RECORDS]
      for (let p = 0; p < 8; p++) {
        records.push(
          aRecord('position', {
            id: `rec_pos_x${p}`,
            organization: `Org ${p}`,
            title: `Role ${p}`,
            start: `${2000 + p}`,
            end: `${2001 + p}`
          }),
          aRecord('achievement', { id: `rec_ach_x${p}`, positionId: `rec_pos_x${p}`, text: 'Owned the pricing plan' })
        )
        for (let i = 0; i < 6; i++) {
          a.lines.push({
            section: 'experience',
            positionId: `rec_pos_x${p}`,
            text: `Owned the pricing plan, step ${String.fromCharCode(97 + i)}, covering the monetization plan for self-serve and sales-led customers across regions, with finance and sales in the loop each quarter, and a long explanation that keeps going so that the page fills up fast.`,
            restsOn: [`rec_ach_x${p}`]
          })
        }
      }
      const { mount, rt } = await setup({ ai: a, records })
      mount()
      await write()
      const dlg = await open()
      expect(await within(dlg).findByText('This runs over two pages. Remove a few lines.')).toBeTruthy()
      fireEvent.click(within(dlg).getByRole('button', { name: 'Download PDF' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
    })
    it('does not warn about pages for a short resume', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const dlg = await open()
      await waitFor(() => expect(within(dlg).getByRole('button', { name: 'Download PDF' })).toBeTruthy())
      expect(within(dlg).queryByText('This runs over two pages. Remove a few lines.')).toBeNull()
    })
  })
})
