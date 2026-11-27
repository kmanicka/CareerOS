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
    const titles = within(exp).getAllByText(/Product Manager|Business Analyst/).map((e) => e.textContent)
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
    fireEvent.click(screen.getByRole('button', { name: 'Where this came from' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(within(region('Skills')).queryByText('SQL')).toBeNull())
    expect((await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'SQL')!.prov.review).toBe('rejected')
    await paste()
    await screen.findByText(new RegExp(`Added 0 records`))
    expect(within(region('Skills')).queryByText('SQL')).toBeNull()
    expect((await repo.records.all())).toHaveLength(N)
  })
})

describe('editing by hand', () => {
  it('edits a record: confirmed, quote is the typed text, source is typed', async () => {
    const { repo } = setup()
    await addPasted()
    open(/^Roadmapping/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Where this came from' }))
    expect(screen.getByTestId('where').textContent).toContain(evil)
    expect(container.querySelector('img')).toBeNull()
  })
})
