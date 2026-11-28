import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { N, addPasted, byKind, fixture, open, paste, region, resume, setup } from '../../test/screens/profile'
import { describeRead } from './copy'

afterEach(cleanup)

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

  it('shows the source words of a fact that is not confirmed without opening it (#49)', async () => {
    setup()
    await addPasted()
    const words = within(region('Skills')).getAllByTestId('source-words')
    expect(words.length).toBeGreaterThan(0)
    expect(words.some((w) => w.textContent?.includes('Pasted resume') && w.textContent.includes('Roadmapping'))).toBe(
      true
    )
  })

  it('shows the source words of a confirmed fact on demand', async () => {
    setup()
    await addPasted()
    fireEvent.click(within(region('Skills')).getByRole('button', { name: /^Confirm all/ }))
    await waitFor(() => expect(within(region('Skills')).queryAllByTestId('source-words')).toHaveLength(0))
    open(/^Roadmapping/, region('Skills'))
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
    fireEvent.click(within(region('Skills')).getByRole('button', { name: /^Confirm all \d+$/ }))
    await waitFor(() => expect(within(region('Skills')).queryByRole('button', { name: /^Confirm all/ })).toBeNull())
    expect((await byKind(repo, 'skill')).every((r) => r.prov.review === 'confirmed')).toBe(true)
    expect((await byKind(repo, 'education')).every((r) => r.prov.review === 'unreviewed')).toBe(true)
  })

  it('confirms everything from one source', async () => {
    const { repo, container } = setup()
    await addPasted()
    fireEvent.click(screen.getByRole('button', { name: `Confirm ${N} from this source` }))
    await waitFor(() => expect(container.querySelectorAll('.entry.marked').length).toBe(0))
    expect((await repo.records.all()).every((r) => r.prov.review === 'confirmed')).toBe(true)
    expect(screen.queryByRole('button', { name: /from this source$/ })).toBeNull()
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
    // Confirm, Edit and Reject: a fact that is not confirmed shows its source words already, with no "Where" button.
    expect(names.length).toBe(N * 3)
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

describe('what the profile says about facts that are not confirmed (#56)', () => {
  it('never says unconfirmed facts are unused, because fit reads and resumes use them, marked', async () => {
    setup()
    await screen.findByText('Nothing here yet')
    expect(screen.getByText(/Facts you haven't confirmed are marked wherever they're used/)).toBeTruthy()
    expect(screen.queryByText(/Nothing (is used|counts) until you confirm/)).toBeNull()
  })
})

describe('a fact Claude reworded (#49)', () => {
  const reworded = () => {
    const ai = JSON.parse(JSON.stringify(fixture))
    const a = ai.records.find((r: { kind: string }) => r.kind === 'achievement')
    // Same figures and words, in another order: kept, but marked as changed.
    a.text = 'Added $2.4M ARR in two quarters by leading the migration to usage-based pricing'
    return { ai, text: a.text as string }
  }
  it('is marked, shows the words not in its source, and is left out of Confirm all', async () => {
    const { ai, text } = reworded()
    const { repo } = setup(ai)
    await addPasted()
    const exp = region('Experience')
    expect(within(exp).getByText('Reworded by Claude')).toBeTruthy()
    expect(within(exp).getByText(/Words not in the source: .*leading/)).toBeTruthy()
    expect(within(exp).getByText(/1 reworded by Claude/)).toBeTruthy()
    fireEvent.click(within(exp).getByRole('button', { name: /^Confirm all \d+$/ }))
    await waitFor(() => expect(within(exp).queryByRole('button', { name: /^Confirm all/ })).toBeNull())
    const ach = (await repo.records.all()).find((r) => r.kind === 'achievement' && r.text === text)!
    expect(ach.prov).toMatchObject({ review: 'unreviewed', changed: true })
  })
})

describe('adding a fact the checks left out (#52)', () => {
  it('opens Add by hand on an achievement in the words of a resume line', async () => {
    setup(undefined, { add: 'Led the migration to Stripe billing' })
    const box = await screen.findByDisplayValue('Led the migration to Stripe billing')
    expect(box).toBeTruthy()
  })
})

describe('what a read left out (#52)', () => {
  it('lists each fact the checks left out, and offers to add it by hand', async () => {
    const ai = JSON.parse(JSON.stringify(fixture))
    ai.records.push({ kind: 'skill', name: 'Kubernetes', prov: { quote: 'Kubernetes' } })
    setup(ai)
    await addPasted()
    fireEvent.click(screen.getByRole('button', { name: 'Show what was left out' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add by hand: Kubernetes' }))
    expect(await screen.findByDisplayValue('Kubernetes')).toBeTruthy()
  })
})

describe('undo and bringing back (#53)', () => {
  it('undoes a confirm from the toast', async () => {
    const { repo } = setup()
    await addPasted()
    fireEvent.click(within(region('Skills')).getByRole('button', { name: /^Confirm all \d+$/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () =>
      expect((await byKind(repo, 'skill')).every((r) => r.prov.review === 'unreviewed')).toBe(true)
    )
  })
  it('undoes a reject, and brings a rejected fact back from the Rejected list', async () => {
    const { repo } = setup()
    await addPasted()
    open(/^SQL/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Reject SQL' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () =>
      expect((await byKind(repo, 'skill')).find((r) => r.kind === 'skill' && r.name === 'SQL')!.prov.review).toBe(
        'unreviewed'
      )
    )
    open(/^SQL/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Reject SQL' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Rejected (1)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bring back SQL' }))
    await waitFor(() => expect(within(region('Skills')).getByText('SQL', { selector: '.entry-title' })).toBeTruthy())
  })
})

describe('your words (#54)', () => {
  it('saves a description of a fact in new words, linked to it, and refuses one that adds a figure', async () => {
    const { repo } = setup()
    await addPasted()
    const ach = (await byKind(repo, 'achievement'))[0]
    fireEvent.click(within(region('Experience')).getByRole('button', { name: /^Confirm all \d+$/ }))
    await waitFor(() => expect(within(region('Experience')).queryByRole('button', { name: /^Confirm all/ })).toBeNull())
    open(
      new RegExp(`^${ach.kind === 'achievement' ? ach.text.slice(0, 20).replace(/[$.]/g, '\\$&') : ''}`),
      region('Experience')
    )
    fireEvent.click(within(region('Experience')).getAllByRole('button', { name: /^Describe in your own words/ })[0])
    const box = screen.getByLabelText('In your own words')
    fireEvent.change(box, { target: { value: 'Moved 999 customers to a new billing model' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/number isn't in your profile/)
    fireEvent.change(box, { target: { value: 'Moved customers to a new billing model' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () =>
      expect((await byKind(repo, 'achievement')).some((r) => r.kind === 'achievement' && r.bridgeOf)).toBe(true)
    )
    expect(await screen.findByText('Your words')).toBeTruthy()
  })
  it('opens the editor straight from a fit read, with the requirement as a prompt', async () => {
    const first = setup()
    await addPasted()
    const ach = (await byKind(first.repo, 'achievement'))[0]
    cleanup()
    // A second screen over the same store, opened at #/profile?bridge=…
    const { renderWithStore } = await import('../../test/render')
    const { ProfileScreen } = await import('./ProfileScreen')
    renderWithStore({ rt: first.rt, repo: first.repo }, ({ repo, rt }) => (
      <ProfileScreen repo={repo} rt={rt} bridge={{ id: ach.id, for: 'Payments software experience' }} />
    ))
    expect(await screen.findByText('Written for: Payments software experience')).toBeTruthy()
    expect(screen.getByLabelText('In your own words')).toBeTruthy()
  })
})
