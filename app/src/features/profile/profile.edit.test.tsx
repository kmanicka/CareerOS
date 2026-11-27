import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo } from '../../model/repo'
import { SAVE_FAILED, fakeRuntime } from '../../test/builders'
import { N, addPasted, byKind, fixture, open, paste, region, resume, setup } from '../../test/screens/profile'
import { ProfileScreen } from './index'

afterEach(cleanup)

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
    const rt = fakeRuntime()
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
  const unhandled: unknown[] = []
  const onUnhandled = (e: unknown) => unhandled.push(e)

  function flaky() {
    const rt = fakeRuntime({ ai: { readResume: JSON.parse(JSON.stringify(fixture)) } })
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
