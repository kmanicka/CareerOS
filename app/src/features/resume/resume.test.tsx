import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import answer from '../../../fixtures/ai/writeResume.acme.json'
import { AiError, aiMessage } from '../../ai/errors'
import type { WriteAnswer } from '../../ai/tasks/writeResume'
import { extractText } from '../../ingest/extractText'
import { createRepo } from '../../model/repo'
import type { Rec } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import { NO_PROFILE, TargetScreen } from '../fit'
import { FIT, RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { buildResume } from './index'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const fresh = () => JSON.parse(JSON.stringify(answer)) as WriteAnswer
type Line = WriteAnswer['lines'][number]
const SAVE_FAILED = "That didn't save. Check your connection and try again."

interface Opts {
  ai?: unknown
  records?: Rec[]
  fit?: boolean
}
async function setup(o: Opts = {}) {
  const prompts: string[] = []
  const reply = 'ai' in o ? o.ai : fresh()
  const rt = localRuntime({
    ai: {
      writeResume: ((p: string) => {
        prompts.push(p)
        const r = typeof reply === 'function' ? (reply as (p: string) => unknown)(p) : reply
        if (r instanceof AiError) throw r
        return r
      }) as never
    }
  })
  const repo = createRepo(rt.store)
  await repo.targets.put(TARGET)
  for (const r of o.records ?? RESUME_RECORDS) await repo.records.put(r)
  if (o.fit !== false) await repo.fitReads.put(FIT)
  const mount = () => render(<TargetScreen repo={repo} rt={rt} targetId={TARGET.id} />)
  return { rt, repo, prompts, mount }
}
const latest = async (repo: ReturnType<typeof createRepo>) => {
  const all = (await repo.resumes.all()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  return all[0]
}
const write = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Write resume' }))
  await screen.findByRole('region', { name: 'Experience' })
}
const lineItem = (text: string | RegExp) => screen.getByText(text).closest('li') as HTMLElement
const asBlob = (data: Blob | string): Blob => (typeof data === 'string' ? new Blob([data]) : data)

describe('buildResume', () => {
  it('saves a new version of the checked lines only; education and credentials are written when it is shown', async () => {
    const { repo, rt, prompts } = await setup()
    const { doc, dropped } = await buildResume(repo, rt, TARGET.id)
    expect(dropped).toBe(0)
    expect(prompts).toHaveLength(1)
    expect(doc.targetId).toBe(TARGET.id)
    expect(doc.lines.map((l) => l.section)).toEqual([
      'summary',
      'experience',
      'experience',
      'experience',
      'skills',
      'skills',
      'skills'
    ])
    expect(new Set(doc.lines.map((l) => l.id)).size).toBe(doc.lines.length)
    expect(await repo.resumes.get(doc.id)).toEqual(doc)
  })
  it('sends only non-rejected records', async () => {
    const { repo, rt, prompts } = await setup()
    await buildResume(repo, rt, TARGET.id)
    expect(prompts[0]).not.toContain('rec_rejected')
  })
  it('counts and removes what the profile does not support', async () => {
    const a = fresh()
    a.lines.push(
      { section: 'experience', positionId: 'rec_pos_dash', text: 'Increased revenue 60%.', restsOn: ['rec_ach_dash'] },
      { section: 'summary', text: 'Kubernetes expert with 12 years of experience', restsOn: [] }
    )
    const { repo, rt } = await setup({ ai: a })
    const { doc, dropped } = await buildResume(repo, rt, TARGET.id)
    expect(dropped).toBe(2)
    expect(doc.lines.map((l) => l.text).join('\n')).not.toMatch(/60%|Kubernetes/)
  })
  it('keeps each build as a version, newest last', async () => {
    const { repo, rt } = await setup()
    const a = await buildResume(repo, rt, TARGET.id)
    const b = await buildResume(repo, rt, TARGET.id)
    expect((await repo.resumes.all()).map((d) => d.id).sort()).toEqual([a.doc.id, b.doc.id].sort())
    expect(b.doc.createdAt > a.doc.createdAt).toBe(true)
  })
  it('checks again against what is stored after Claude answers', async () => {
    const { repo, rt } = await setup({
      // The person rejects a record while Claude is working.
      ai: async () => {
        await repo.setReview('rec_ach_conv', 'rejected')
        return fresh()
      }
    })
    const { doc, dropped } = await buildResume(repo, rt, TARGET.id)
    expect(doc.lines.some((l) => l.text.startsWith('Raised trial-to-active'))).toBe(false)
    // the experience line and the summary line both rested on it
    expect(doc.lines.some((l) => l.section === 'summary')).toBe(false)
    expect(dropped).toBe(2)
  })
  it('does not touch an earlier version the person edited while Claude worked', async () => {
    const { repo, rt } = await setup()
    const first = await buildResume(repo, rt, TARGET.id)
    const rt2 = localRuntime({
      ai: {
        writeResume: (async () => {
          await repo.resumes.put({ ...first.doc, lines: first.doc.lines.filter((l) => l.section !== 'skills') })
          return fresh()
        }) as never
      }
    })
    await buildResume(repo, rt2, TARGET.id)
    expect((await repo.resumes.get(first.doc.id))!.lines.every((l) => l.section !== 'skills')).toBe(true)
  })
  it('needs a fit read, and says so', async () => {
    const { repo, rt } = await setup({ fit: false })
    await expect(buildResume(repo, rt, TARGET.id)).rejects.toThrow('Read the fit first.')
    expect(await repo.resumes.all()).toEqual([])
  })
  it('defers to the fit message when no record is usable', async () => {
    const { repo, rt } = await setup({
      records: RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'rejected' as const } }))
    })
    await expect(buildResume(repo, rt, TARGET.id)).rejects.toThrow(NO_PROFILE)
  })
  it('passes on a Claude error and saves nothing', async () => {
    const { repo, rt } = await setup({ ai: new AiError('rate-limited') })
    await expect(buildResume(repo, rt, TARGET.id)).rejects.toMatchObject({ code: 'rate-limited' })
    expect(await repo.resumes.all()).toEqual([])
  })
  it('saves nothing when the job was removed meanwhile', async () => {
    const { repo, rt } = await setup({
      ai: () => {
        void repo.targets.remove(TARGET.id)
        return fresh()
      }
    })
    await expect(buildResume(repo, rt, TARGET.id)).rejects.toThrow()
    expect(await repo.resumes.all()).toEqual([])
  })
})

describe('the resume panel', () => {
  it('says "Read the fit first." when there is no fit read yet', async () => {
    const { mount } = await setup({ fit: false })
    mount()
    expect(await screen.findByText('Read the fit first.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Read the fit' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Write resume' })).toBeNull()
  })
  it('shows the fit panel message and no resume panel when there are no usable records', async () => {
    const { mount } = await setup({ records: [] })
    mount()
    expect(await screen.findByText(NO_PROFILE)).toBeTruthy()
    expect(screen.queryByText('Read the fit first.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Write resume' })).toBeNull()
  })
  it('writes a resume with headings from the profile and the lines in order', async () => {
    const { mount } = await setup()
    mount()
    await write()
    expect(screen.getByText('Jordan Rivera')).toBeTruthy()
    expect(screen.getByText(/Austin, TX · jordan.rivera@example.com/)).toBeTruthy()
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual(['Summary', 'Experience', 'Skills', 'Education', 'Credentials'])
    const positions = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(positions).toEqual([
      'Senior Product Manager, Monetization · Northwind Labs · Jan 2025 – Present',
      'Product Manager, Growth · Northwind Labs · Mar 2023 – Dec 2024',
      'Product Manager, Dashboards · Acme Analytics · Jan 2022 – Feb 2023'
    ])
    expect(screen.getByText('Master of Business Administration, Lakeshore University, 2023')).toBeTruthy()
  })
  it('says how many Claude lines were left out', async () => {
    const a = fresh()
    a.lines.push({ section: 'summary', text: 'Increased revenue by 300%.', restsOn: ['rec_ach_pricing'] })
    const { mount } = await setup({ ai: a })
    mount()
    await write()
    expect(screen.getByText(/1 line Claude suggested was left out/)).toBeTruthy()
    expect(screen.queryByText('Increased revenue by 300%.')).toBeNull()
  })
  it('shows what Claude said when it cannot write', async () => {
    const { mount, repo } = await setup({ ai: new AiError('unavailable') })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write resume' }))
    expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
    expect(await repo.resumes.all()).toEqual([])
  })
  it('shows the saved resume when the screen opens again', async () => {
    const { mount, repo, rt } = await setup()
    await buildResume(repo, rt, TARGET.id)
    mount()
    expect(await screen.findByRole('region', { name: 'Experience' })).toBeTruthy()
  })
  it('shows a banner when a build cannot be saved', async () => {
    const { mount, repo } = await setup()
    mount()
    const button = await screen.findByRole('button', { name: 'Write resume' })
    const put = repo.resumes.put
    repo.resumes.put = async () => {
      throw new Error('disk')
    }
    fireEvent.click(button)
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    repo.resumes.put = put
  })

  describe('what a line rests on', () => {
    it('marks lines resting on unreviewed records in the margin, counts them once at the top, and clears the mark when the record is confirmed', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      const row = lineItem(/Led the migration to usage-based pricing and added/)
      expect(row.classList.contains('marked')).toBe(true)
      expect(within(row).getByText("Rests on a fact you haven't confirmed.")).toBeTruthy()
      expect(within(row).queryByText('Confirm before sending')).toBeNull()
      expect(lineItem(/Raised trial-to-active/).classList.contains('marked')).toBe(false)
      expect(screen.getByText("8 lines rest on facts you haven't confirmed")).toBeTruthy()
      fireEvent.click(within(row).getAllByRole('button')[0])
      const basis = within(row).getByRole('list', { name: 'What this line rests on' })
      expect(within(basis).getByText(/Led the migration to usage-based pricing: added/)).toBeTruthy()
      expect(within(basis).getByText('Not confirmed yet')).toBeTruthy()
      fireEvent.click(within(basis).getByRole('button', { name: 'Confirm' }))
      await waitFor(() =>
        expect(lineItem(/Led the migration to usage-based pricing and added/).classList.contains('marked')).toBe(false)
      )
      expect(screen.getByText("7 lines rest on facts you haven't confirmed")).toBeTruthy()
      expect((await repo.records.get('rec_ach_pricing'))!.prov.review).toBe('confirmed')
    })
    it('names a confirmed record as confirmed, with nothing to confirm', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const row = lineItem(/Raised trial-to-active/)
      fireEvent.click(within(row).getAllByRole('button')[0])
      expect(within(row).getByText('Confirmed')).toBeTruthy()
      expect(within(row).queryByRole('button', { name: 'Confirm' })).toBeNull()
    })
  })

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
        text: 'Owned pricing and packaging for two plans.',
        restsOn: ['rec_ach_pricing']
      })
      const { mount, repo } = await setup({ ai: a })
      mount()
      await write()
      fireEvent.click(within(lineItem(/Led the migration/)).getByRole('button', { name: /^Move down:/ }))
      await waitFor(async () => {
        const doc = await latest(repo)
        const senior = doc.lines.filter((l) => l.positionId === 'rec_pos_senior').map((l) => l.text)
        expect(senior[0]).toBe('Owned pricing and packaging for two plans.')
      })
      expect((await latest(repo)).lines.filter((l) => l.positionId === 'rec_pos_growth')).toHaveLength(1)
    })
  })

  describe('versions', () => {
    it('shows no comparison with only one version', async () => {
      const { mount } = await setup()
      mount()
      await write()
      expect(screen.queryByRole('button', { name: 'Compare with the previous version' })).toBeNull()
    })
    it('compares the full text of the previous version with the current one as a redline', async () => {
      let n = 0
      const { mount, repo } = await setup({
        ai: () => {
          const a = fresh()
          if (n++ > 0) a.lines[1] = { ...a.lines[1], text: 'Led the migration to usage-based pricing.' } as Line
          return a
        }
      })
      mount()
      await write()
      fireEvent.click(screen.getByRole('button', { name: 'Write it again' }))
      const compare = await screen.findByRole('button', { name: 'Compare with the previous version' })
      expect(await repo.resumes.all()).toHaveLength(2)
      fireEvent.click(compare)
      const red = await waitFor(() => {
        const el = document.querySelector('.redline') as HTMLElement
        expect(el).toBeTruthy()
        return el
      })
      expect(red.querySelector('del')?.textContent).toContain('and added')
      expect(red.textContent).toContain('Senior Product Manager, Monetization · Northwind Labs · Jan 2025 – Present')
      expect(red.textContent).toContain('Jordan Rivera')
    })
  })

  describe('education and credentials', () => {
    it('follow the profile as it is now, without building again', async () => {
      const { mount, repo } = await setup()
      mount()
      await write()
      expect(screen.getByText('Master of Business Administration, Lakeshore University, 2023')).toBeTruthy()
      cleanup()
      const mba = (await repo.records.get('rec_edu_mba'))!
      await repo.records.put({ ...mba, degree: 'MS', school: 'Harbor College' } as Rec)
      await repo.records.put({
        id: 'rec_cred_new',
        kind: 'credential',
        name: 'Pricing Certificate',
        issued: '2026',
        prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
        updatedAt: 'x'
      })
      mount()
      expect(await screen.findByText('MS, Harbor College, 2023')).toBeTruthy()
      expect(screen.getByText('Pricing Certificate, 2026')).toBeTruthy()
      expect(screen.queryByText(/Lakeshore University, 2023/)).toBeNull()
      expect(await repo.resumes.all()).toHaveLength(1)
    })
    it('have no edit, move or remove', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const row = lineItem(/Lakeshore University, 2023/)
      expect(
        within(row)
          .queryAllByRole('button')
          .filter((b) => /Edit|Move|Remove/.test(b.textContent ?? ''))
      ).toEqual([])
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
      const records = [...RESUME_RECORDS]
      for (let p = 0; p < 8; p++) {
        records.push({
          id: `rec_pos_x${p}`,
          kind: 'position',
          organization: `Org ${p}`,
          title: `Role ${p}`,
          start: `${2000 + p}`,
          end: `${2001 + p}`,
          prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
          updatedAt: 'x'
        })
        records.push({
          id: `rec_ach_x${p}`,
          kind: 'achievement',
          positionId: `rec_pos_x${p}`,
          text: 'Owned the pricing plan',
          numbers: [],
          prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
          updatedAt: 'x'
        })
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

  describe('no scores', () => {
    it('shows no percentage or score words of its own', async () => {
      const { mount } = await setup()
      mount()
      await write()
      const own = [...document.querySelectorAll('.resume .btn, .resume h2, .resume h3, .resume .hint')]
        .map((e) => e.textContent)
        .join(' ')
      expect(own).not.toMatch(/%|score|\bAI\b/i)
    })
  })
})
