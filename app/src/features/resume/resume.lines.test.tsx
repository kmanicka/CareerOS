import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { extractText } from '../../ingest/extractText'
import { asBlob, fresh, latest, lineItem, setup, write } from '../../test/screens/resume'

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('the resume panel', () => {
  describe('editing a line', () => {
    const edit = async (row: HTMLElement, value: string) => {
      fireEvent.click(within(row).getByRole('button', { name: /^Edit:/ }))
      const box = within(row).getByRole('textbox') as HTMLTextAreaElement
      fireEvent.change(box, { target: { value } })
      fireEvent.blur(box)
      return box
    }
    it('keeps an edit that passes, in the latest version, with what it rests on', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      await edit(lineItem(/Raised trial-to-active/), 'Raised trial-to-active conversion from 31% to 37%.')
      await screen.findByText('Raised trial-to-active conversion from 31% to 37%.')
      const doc = await latest(repo)
      const line = doc.lines.find((l) => l.text === 'Raised trial-to-active conversion from 31% to 37%.')!
      expect(line).toMatchObject({ section: 'experience', positionId: 'rec_pos_growth', restsOn: ['rec_ach_conv'] })
      expect(await repo.resumes.all()).toHaveLength(1) // in place, not a new version
    })
    it('refuses a title the profile lacks, naming it in lower case', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      await edit(row, 'Raised trial-to-active conversion from 31% to 37% as director.')
      expect(
        await within(row).findByText('"director" isn\'t in your profile. Add it there first, or change the line.')
      ).toBeTruthy()
      expect((await latest(repo)).lines.some((l) => /director/.test(l.text))).toBe(false)
    })
    it('does not save a number the profile lacks, says so in words, and keeps the editor open', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      await edit(row, 'Raised trial-to-active conversion from 31% to 60%.')
      expect(
        await within(row).findByText(
          "This number isn't in your profile. Add the achievement first, or change the number."
        )
      ).toBeTruthy()
      expect(within(row).getByRole('textbox')).toBeTruthy()
      expect((await latest(repo)).lines.some((l) => l.text.includes('60%'))).toBe(false)
      fireEvent.click(within(row).getByRole('button', { name: 'Change it back' }))
      expect(within(row).queryByRole('textbox')).toBeNull()
      expect(screen.getByText(/Raised trial-to-active conversion from 31% to 37% across 14 experiments/)).toBeTruthy()
    })
    it('says a rejected record or a missing one in words', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      await repo.setReview('rec_ach_conv', 'rejected')
      await edit(row, 'Raised trial-to-active conversion from 31% to 37%.')
      expect(await within(row).findByText('This line rests on something you rejected.')).toBeTruthy()
      await repo.records.remove('rec_ach_conv')
      fireEvent.change(within(row).getByRole('textbox'), { target: { value: 'Raised conversion.' } })
      fireEvent.blur(within(row).getByRole('textbox'))
      expect(await within(row).findByText('This line no longer rests on anything in your profile.')).toBeTruthy()
    })
    it('does not save a name the profile lacks, and names it', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      const row = lineItem(/Led the migration to usage-based pricing and added/)
      await edit(row, 'Led the migration to usage-based pricing at Stripe as Head of Payments.')
      expect(
        await within(row).findByText('"Stripe" isn\'t in your profile. Add it there first, or change the line.')
      ).toBeTruthy()
      expect((await latest(repo)).lines.some((l) => l.text.includes('Stripe'))).toBe(false)
    })
    it('does not save a spelled-out number the profile lacks', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      await edit(row, 'Raised trial-to-active conversion and doubled it.')
      expect(
        await within(row).findByText('"doubled" isn\'t in your profile. Add it there first, or change the line.')
      ).toBeTruthy()
    })
    it("judges words the person types only by the name and number rules, not the posting's wording", async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      await edit(lineItem(/Raised trial-to-active/), 'Raised trial-to-active conversion for payments and billing.')
      await screen.findByText('Raised trial-to-active conversion for payments and billing.')
      expect((await latest(repo)).lines.some((l) => l.text.includes('payments and billing'))).toBe(true)
    })
    it('does not save an empty line', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      await edit(row, '   ')
      expect(await within(row).findByText("A line can't be empty. Remove it instead.")).toBeTruthy()
    })
    it('re-checks the mark after an edit', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const row = lineItem(/Led the migration to usage-based pricing and added/)
      await edit(row, 'Led the migration to usage-based pricing and added $2.4M ARR.')
      await screen.findByText('Led the migration to usage-based pricing and added $2.4M ARR.')
      expect(
        lineItem('Led the migration to usage-based pricing and added $2.4M ARR.').classList.contains('marked')
      ).toBe(true)
    })
    it('offers no edit for headings, positions, skills, education or credentials', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const edits = screen.getAllByRole('button', { name: /^Edit:/ })
      expect(edits).toHaveLength(4) // one summary line and three experience lines
      expect(within(lineItem('SQL')).queryByRole('button', { name: /^Edit:/ })).toBeNull()
      expect(within(lineItem(/Lakeshore University, 2023/)).queryByRole('button', { name: /^Edit:/ })).toBeNull()
    })
  })

  describe('removing and moving lines', () => {
    it('removes a line from the latest version', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      fireEvent.click(within(lineItem('SQL')).getByRole('button', { name: /^Remove:/ }))
      await waitFor(() => expect(screen.queryByText('SQL')).toBeNull())
      expect((await latest(repo)).lines.some((l) => l.text === 'SQL')).toBe(false)
    })
    it('puts a removed line back from the Undo toast (#53)', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      fireEvent.click(within(lineItem('SQL')).getByRole('button', { name: /^Remove:/ }))
      fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
      await waitFor(async () => expect((await latest(repo)).lines.some((l) => l.text === 'SQL')).toBe(true))
    })
    it('moves a line up and down within its section, and no further', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      expect((within(lineItem('SQL')).getByRole('button', { name: /^Move up:/ }) as HTMLButtonElement).disabled).toBe(
        true
      )
      fireEvent.click(within(lineItem('SQL')).getByRole('button', { name: /^Move down:/ }))
      await waitFor(async () => {
        const skills = (await latest(repo)).lines.filter((l) => l.section === 'skills').map((l) => l.text)
        expect(skills).toEqual(['Pricing and packaging', 'SQL', 'Stakeholder management'])
      })
      const items = within(screen.getByRole('region', { name: 'Skills' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent)
      expect(items[0]).toContain('Pricing and packaging')
      fireEvent.click(within(lineItem('SQL')).getByRole('button', { name: /^Move down:/ }))
      await waitFor(() =>
        expect(
          (within(lineItem('SQL')).getByRole('button', { name: /^Move down:/ }) as HTMLButtonElement).disabled
        ).toBe(true)
      )
    })
    it('keeps a moved line inside its position', async () => {
      const a = fresh()
      a.lines.splice(2, 0, {
        section: 'experience',
        positionId: 'rec_pos_senior',
        text: 'Ran pricing and packaging for two plans.',
        restsOn: ['rec_ach_pricing']
      })
      const { mount, repo } = await setup({ ai: a })
      mount()
      await write()
      fireEvent.click(within(lineItem(/Led the migration/)).getByRole('button', { name: /^Move down:/ }))
      await waitFor(async () => {
        const doc = await latest(repo)
        const senior = doc.lines.filter((l) => l.positionId === 'rec_pos_senior').map((l) => l.text)
        expect(senior[0]).toBe('Ran pricing and packaging for two plans.')
      })
      expect((await latest(repo)).lines.filter((l) => l.positionId === 'rec_pos_growth')).toHaveLength(1)
    })
  })

  describe('lines that no longer stand', () => {
    it('shows a line whose record was rejected since, says why, and leaves it out of the download', async () => {
      const { mount, repo, rt } = await setup()
      mount()
      await write()
      await repo.setReview('rec_ach_dash', 'rejected')
      cleanup()
      mount()
      const row = await waitFor(() => lineItem(/Shipped self-serve dashboards/))
      expect(within(row).getByText('Not in the download')).toBeTruthy()
      expect(within(row).getByText('This line rests on something you rejected.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Download' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Download Word' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
      const r = await extractText(new File([asBlob(rt.saved[0].data)], 'x.docx'))
      expect(r.ok && r.text).toBeTruthy()
      if (r.ok) {
        expect(r.text).not.toContain('analyst ticket')
        expect(r.text).toContain('Raised trial-to-active')
      }
    })
  })
})
