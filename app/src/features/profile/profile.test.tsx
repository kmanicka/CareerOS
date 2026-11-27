import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo, type Repo } from '../../model/repo'
import type { Rec } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import fixture from '../../../fixtures/ai/readResume.jordan.json'
import { ProfileScreen } from './index'
import { describeRead } from './profileStore'

afterEach(cleanup)

const resume = readFileSync(join(__dirname, '../../../fixtures/jordan/resume.txt'), 'utf8')
const N = fixture.records.length

function setup(ai: unknown = JSON.parse(JSON.stringify(fixture))) {
  const rt = localRuntime({ ai: { readResume: ai as any } })
  const repo = createRepo(rt.store)
  const view = render(<ProfileScreen repo={repo} rt={rt} />)
  return { rt, repo, ...view }
}
const paste = async (text = resume) => {
  fireEvent.change(await screen.findByLabelText('Paste your resume'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Read pasted text' }))
}
const addPasted = async () => {
  await paste()
  await screen.findByText(/Added \d+ records/)
}
const region = (name: string) => screen.getByRole('region', { name })
const open = (name: RegExp | string, within_: HTMLElement | undefined = undefined) => {
  const scope = within_ ? within(within_) : screen
  fireEvent.click(scope.getByRole('button', { name }))
}
const byKind = async (repo: Repo, kind: Rec['kind']) => (await repo.records.all()).filter((r) => r.kind === kind)

describe('adding a source', () => {
  it('reads pasted text into unreviewed records grouped by section', async () => {
    const { repo } = setup()
    await addPasted()
    expect(screen.getByText(new RegExp(`Added ${N} records from Pasted resume`))).toBeTruthy()
    for (const name of ['Person', 'Experience', 'Education', 'Credentials', 'Skills']) expect(region(name)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Links' })).toBeNull()
    expect(within(region('Person')).getByText('Jordan Rivera')).toBeTruthy()
    const src = (await repo.sources.all())[0]
    expect(src).toMatchObject({ kind: 'resume', name: 'Pasted resume', text: resume })
    expect((await repo.records.all()).every((r) => r.prov.review === 'unreviewed')).toBe(true)
  })

  it('reads a resume file', async () => {
    const { repo } = setup()
    const file = new File([resume], 'resume.txt', { type: 'text/plain' })
    fireEvent.change(await screen.findByLabelText('Resume file'), { target: { files: [file] } })
    await screen.findByText(new RegExp(`Added ${N} records from resume.txt`))
    expect((await repo.sources.all())[0].name).toBe('resume.txt')
  })

  it('says it could not read a file and offers the paste box', async () => {
    const { repo } = setup()
    const file = new File(['too short'], 'empty.txt', { type: 'text/plain' })
    fireEvent.change(await screen.findByLabelText('Resume file'), { target: { files: [file] } })
    expect(await screen.findByText(/We couldn't read text from this file/)).toBeTruthy()
    expect(screen.getByLabelText('Paste your resume')).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('refuses pasted text that is too short or too long, saving nothing', async () => {
    const { repo } = setup()
    await paste('x'.repeat(199))
    expect(await screen.findByText(/We couldn't read text from this file/)).toBeTruthy()
    await paste('x'.repeat(200_001))
    expect(await screen.findByText("That's too long to read in one go. Paste a shorter section.")).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('counts a record whose quote is not in the resume as left out, and never saves it', async () => {
    const ai = JSON.parse(JSON.stringify(fixture))
    ai.records.push({ kind: 'skill', name: 'Kubernetes', prov: { quote: 'Kubernetes expert' } })
    const { repo } = setup(ai)
    await addPasted()
    expect(screen.getByText(/1 was left out because its words aren't in your resume/)).toBeTruthy()
    expect(screen.queryByText('Kubernetes')).toBeNull()
    expect((await repo.records.all()).some((r) => r.kind === 'skill' && r.name === 'Kubernetes')).toBe(false)
  })
})

describe('reading the profile', () => {
  it('lists positions newest first with achievements beneath', async () => {
    setup()
    await addPasted()
    const exp = region('Experience')
    const titles = within(exp)
      .getAllByText(/Product Manager|Business Analyst/)
      .map((e) => e.textContent)
    const iSenior = titles.findIndex((t) => t?.startsWith('Senior'))
    const iGrowth = titles.findIndex((t) => t === 'Product Manager, Growth')
    const iBA = titles.findIndex((t) => t === 'Business Analyst')
    expect(iSenior).toBeLessThan(iGrowth)
    expect(iGrowth).toBeLessThan(iBA)
    const senior = within(exp).getByRole('button', { name: /Senior Product Manager, Monetization/ })
    const usage = within(exp).getByRole('button', { name: /Led the migration to usage-based pricing/ })
    const growth = within(exp).getByRole('button', { name: /^Product Manager, Growth/ })
    expect(senior.compareDocumentPosition(usage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(usage.compareDocumentPosition(growth) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows the source and quoted words on demand', async () => {
    setup()
    await addPasted()
    open(/^Roadmapping/, region('Skills'))
    expect(screen.queryByText('Pasted resume', { selector: '.where *, .where' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Where this came from/ }))
    const where = screen.getByTestId('where')
    expect(where.textContent).toContain('Pasted resume')
    expect(where.textContent).toContain('Roadmapping')
  })

  it('marks unreviewed records and confirms one', async () => {
    const { repo, container } = setup()
    await addPasted()
    const marked = () => container.querySelectorAll('.entry.marked').length
    expect(marked()).toBe(N)
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Roadmapping' }))
    await waitFor(() => expect(marked()).toBe(N - 1))
    const skill = (await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'Roadmapping')!
    expect(skill.prov.review).toBe('confirmed')
  })

  it('confirms every unreviewed record in a section', async () => {
    const { repo } = setup()
    await addPasted()
    fireEvent.click(within(region('Skills')).getByRole('button', { name: 'Confirm all' }))
    await waitFor(() => expect(within(region('Skills')).queryByRole('button', { name: 'Confirm all' })).toBeNull())
    expect((await byKind(repo, 'skill')).every((r) => r.prov.review === 'confirmed')).toBe(true)
    expect((await byKind(repo, 'education')).every((r) => r.prov.review === 'unreviewed')).toBe(true)
  })

  it('confirms everything from one source', async () => {
    const { repo, container } = setup()
    await addPasted()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm all from this source' }))
    await waitFor(() => expect(container.querySelectorAll('.entry.marked').length).toBe(0))
    expect((await repo.records.all()).every((r) => r.prov.review === 'confirmed')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Confirm all from this source' })).toBeNull()
  })

  it('hides a rejected record and does not propose it again', async () => {
    const { repo } = setup()
    await addPasted()
    open(/^SQL/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Reject SQL' }))
    await waitFor(() => expect(within(region('Skills')).queryByText('SQL')).toBeNull())
    expect((await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'SQL')!.prov.review).toBe(
      'rejected'
    )
    await paste()
    await screen.findByText(new RegExp(`Added 0 records`))
    expect(within(region('Skills')).queryByText('SQL')).toBeNull()
    expect(await repo.records.all()).toHaveLength(N)
  })
})

describe('focus moves into a form and back to its opener (review B, finding 13)', () => {
  it('the record editor takes focus, and Cancel gives it back to Edit', async () => {
    setup()
    await addPasted()
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Roadmapping' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Name'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit Roadmapping' })))
  })
  it('"Add by hand" takes focus into the form, and gives it back on Cancel', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Add by hand' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Kind'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add by hand' })))
  })
})

describe('editing by hand', () => {
  it('edits a record: confirmed, quote is the typed text, source is typed', async () => {
    const { repo } = setup()
    await addPasted()
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Roadmapping' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Product roadmapping' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await within(region('Skills')).findByText('Product roadmapping')
    const rec = (await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'Product roadmapping')!
    expect(rec.prov.review).toBe('confirmed')
    expect(rec.prov.quote).toBe('Product roadmapping')
    const src = (await repo.sources.all()).find((s) => s.id === rec.prov.sourceId)!
    expect(src.kind).toBe('typed')
    expect(src.name).toBe('Typed by you')
    expect(src.text).toContain('Product roadmapping')
  })

  it('adds a record by hand', async () => {
    const { repo } = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Add by hand' }))
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Skill' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Negotiation' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await within(await screen.findByRole('region', { name: 'Skills' })).findByText('Negotiation')
    const rec = (await byKind(repo, 'skill'))[0]
    expect(rec.prov).toMatchObject({ review: 'confirmed', quote: 'Negotiation' })
    expect((await repo.sources.get(rec.prov.sourceId))!.kind).toBe('typed')
  })

  it('turns Save off for a date that is not YYYY or YYYY-MM', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Add by hand' }))
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Position' } })
    fireEvent.change(screen.getByLabelText('Organization'), { target: { value: 'Initech' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Analyst' } })
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(save.disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '01/2020' } })
    expect(save.disabled).toBe(true)
    expect(screen.getByText(/Use YYYY or YYYY-MM/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2020-01' } })
    expect(save.disabled).toBe(false)
  })
})

describe('when Claude cannot read it', () => {
  it('keeps the source, shows the message and opens the hand-entry form', async () => {
    const { repo } = setup(new AiError('declined'))
    await paste()
    expect(await screen.findByText(aiMessage('declined'))).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Add by hand' })).toBeTruthy()
    expect((await repo.sources.all())[0].text).toBe(resume)
    expect(await repo.records.all()).toHaveLength(0)
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Skill' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Coaching' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await within(await screen.findByRole('region', { name: 'Skills' })).findByText('Coaching')
  })

  it('shows a seeded runtime with no answer as unavailable', async () => {
    const rt = localRuntime()
    render(<ProfileScreen repo={createRepo(rt.store)} rt={rt} />)
    await paste()
    expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
  })
})

describe('text from sources is shown as plain text', () => {
  it('does not turn markup in a record or quote into elements', async () => {
    const evil = '<img src=x onerror=alert(1)>'
    const ai = { records: [{ kind: 'skill', name: evil, prov: { quote: evil } }] }
    const { container } = setup(ai)
    await paste(resume.replace('Spanish', `Spanish, ${evil}`))
    await screen.findByText(/Added 1 record from/)
    expect(container.querySelector('img')).toBeNull()
    open(new RegExp('^<img'), region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: /^Where this came from/ }))
    expect(screen.getByTestId('where').textContent).toContain(evil)
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('when saving fails', () => {
  const SAVE_FAILED = "That didn't save. Check your connection and try again."
  const unhandled: unknown[] = []
  const onUnhandled = (e: unknown) => unhandled.push(e)

  function flaky() {
    const rt = localRuntime({ ai: { readResume: JSON.parse(JSON.stringify(fixture)) } })
    const state = { fail: false }
    const store = {
      ...rt.store,
      put: async (...a: Parameters<typeof rt.store.put>) => {
        if (state.fail) throw new Error('offline')
        return rt.store.put(...a)
      },
      remove: async (...a: Parameters<typeof rt.store.remove>) => {
        if (state.fail) throw new Error('offline')
        return rt.store.remove(...a)
      }
    }
    const runtime = { ...rt, store }
    const repo = createRepo(store)
    const view = render(<ProfileScreen repo={repo} rt={runtime} />)
    return { state, repo, ...view }
  }
  const settle = () => new Promise((r) => setTimeout(r, 20))

  afterEach(() => process.off('unhandledRejection', onUnhandled))
  const arm = () => {
    unhandled.length = 0
    process.on('unhandledRejection', onUnhandled)
  }
  const notBusy = () =>
    expect((screen.getByRole('button', { name: 'Add by hand' }) as HTMLButtonElement).disabled).toBe(false)

  it('shows a banner and keeps the record unreviewed when confirm fails, then clears it on success', async () => {
    arm()
    const { state, repo, container } = flaky()
    await addPasted()
    state.fail = true
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Roadmapping' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    await settle()
    expect(container.querySelectorAll('.entry.marked').length).toBe(N)
    expect((screen.getByRole('button', { name: 'Reject Roadmapping' }) as HTMLButtonElement).disabled).toBe(false)
    state.fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Roadmapping' }))
    await waitFor(() => expect(screen.queryByText(SAVE_FAILED)).toBeNull())
    expect((await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'Roadmapping')!.prov.review).toBe(
      'confirmed'
    )
    expect(unhandled).toEqual([])
  })

  it('can dismiss the banner', async () => {
    const { state } = flaky()
    await addPasted()
    state.fail = true
    fireEvent.click(within(region('Skills')).getByRole('button', { name: 'Confirm all' }))
    await screen.findByText(SAVE_FAILED)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(SAVE_FAILED)).toBeNull()
  })

  it('keeps the record when reject fails', async () => {
    arm()
    const { state, repo } = flaky()
    await addPasted()
    state.fail = true
    open(/^SQL/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Reject SQL' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    await settle()
    expect(within(region('Skills')).getByText('SQL')).toBeTruthy()
    expect((await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'SQL')!.prov.review).toBe(
      'unreviewed'
    )
    expect(unhandled).toEqual([])
  })

  it('keeps the editor open with what was typed when an edit fails, and saves on retry', async () => {
    arm()
    const { state } = flaky()
    await addPasted()
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Roadmapping' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Product roadmapping' } })
    state.fail = true
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    await settle()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Product roadmapping')
    notBusy()
    state.fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await within(region('Skills')).findByText('Product roadmapping')
    expect(screen.queryByText(SAVE_FAILED)).toBeNull()
    expect(unhandled).toEqual([])
  })

  it('keeps the hand-entry form open with its values when adding fails', async () => {
    arm()
    const { state } = flaky()
    fireEvent.click(await screen.findByRole('button', { name: 'Add by hand' }))
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Skill' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Negotiation' } })
    state.fail = true
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    await settle()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Negotiation')
    expect(screen.getByRole('heading', { name: 'Add by hand' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false)
    expect(unhandled).toEqual([])
  })

  it('says it did not save, not that Claude failed, when reading cannot be stored', async () => {
    const { state } = flaky()
    await screen.findByRole('button', { name: 'Add by hand' })
    state.fail = true
    await paste()
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect(screen.queryByText(aiMessage('failed'))).toBeNull()
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Add a resume file' }) as HTMLButtonElement).disabled).toBe(false)
    )
  })
})

describe('screen reader names', () => {
  it('gives every row buttons that name their record, all different', async () => {
    const { container } = setup()
    await addPasted()
    for (const row of container.querySelectorAll('.entry-row')) fireEvent.click(row)
    const names = [...container.querySelectorAll('.entry-body button')].map((b) => b.getAttribute('aria-label'))
    expect(names.every((n) => n && n.length > 0)).toBe(true)
    expect(names).toContain('Confirm Senior Product Manager, Monetization at Northwind Labs')
    expect(names).toContain('Edit Roadmapping')
    expect(new Set(names).size).toBe(names.length)
    expect(names.length).toBe(N * 4)
  })
})

describe('the read summary', () => {
  it('says how many details were left out of kept records, in the right number', () => {
    expect(describeRead('r.pdf', { added: 3, dropped: 0, skipped: 0, fields: 1 })).toBe(
      "Added 3 records from r.pdf. Check each one and confirm it. 1 detail was left out because its words aren't in your resume."
    )
    expect(describeRead('r.pdf', { added: 3, dropped: 1, skipped: 0, fields: 2 })).toBe(
      "Added 3 records from r.pdf. Check each one and confirm it. 1 was left out because its words aren't in your resume. 2 details were left out because their words aren't in your resume."
    )
    expect(describeRead('r.pdf', { added: 3, dropped: 0, skipped: 0, fields: 0 })).not.toContain('detail')
  })
})
