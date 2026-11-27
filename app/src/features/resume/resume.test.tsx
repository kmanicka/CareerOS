import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import type { Rec } from '../../model/types'
import { NO_PROFILE } from '../../domain/profile'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { SAVE_FAILED, aRecord, fakeRuntime } from '../../test/builders'
import { fresh, lineItem, setup, write, type Line } from '../../test/screens/resume'
import { buildResume } from './build'

afterEach(() => {
  cleanup()
  location.hash = ''
})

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
    const rt2 = fakeRuntime({
      ai: {
        writeResume: async () => {
          await repo.resumes.put({ ...first.doc, lines: first.doc.lines.filter((l) => l.section !== 'skills') })
          return fresh()
        }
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
      await repo.records.put(aRecord('credential', { id: 'rec_cred_new', name: 'Pricing Certificate', issued: '2026' }))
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
