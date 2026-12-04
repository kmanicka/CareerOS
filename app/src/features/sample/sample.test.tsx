import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../App'
import { createRepo } from '../../model/repo'
import { localRuntime } from '../../runtime/local'
import { AiError } from '../../runtime/types'

afterEach(cleanup)
beforeEach(() => {
  location.hash = ''
})

/** A brand-new person: nothing stored, and Claude turned off, so any call to it would fail loudly. */
function newPerson() {
  const rt = localRuntime({ ai: { writeResume: new AiError('declined'), assessFit: new AiError('declined') } })
  const json = vi.spyOn(rt.ai, 'json')
  const put = vi.spyOn(rt.store, 'put')
  const remove = vi.spyOn(rt.store, 'remove')
  render(<App boot={() => Promise.resolve(rt)} />)
  return { rt, json, put, remove }
}
const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })

describe('the sample, from Getting started', () => {
  it('shows a checked resume with one refused line and a Skip, without uploading anything', async () => {
    const { json, put, remove } = newPerson()
    await h1('Getting started')
    fireEvent.click(screen.getByRole('button', { name: 'Something else' }))
    fireEvent.click(await screen.findByRole('button', { name: 'See a sample first' }))
    await waitFor(() => expect(location.hash).toBe('#/sample'))
    await h1('A sample: Jordan Lee, a backend engineer, made up')
    // Getting started saved itself before the sample opened; the sample writes nothing of its own.
    put.mockClear()

    // Clearly a sample, and clearly made up.
    expect(screen.getByText('Sample')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'A product manager' }))
    await h1('A sample: Maya Patel, a product manager, made up')
    expect(
      screen.getByText(
        'This is a sample. Maya Patel and both jobs are made up. Nothing here was sent to Claude, and nothing is saved.'
      )
    ).toBeTruthy()

    // The job worth applying to, with its tailored resume and the line the check refused.
    const harbor = screen.getByRole('region', { name: 'Senior Product Manager, Billing at Harbor Pay' })
    expect(within(harbor).getByText('Apply')).toBeTruthy()
    const resume = within(harbor).getByRole('region', { name: 'Tailored resume' })
    expect(
      within(resume).getByText('Led the migration to usage-based pricing and added $2.4M ARR in two quarters.')
    ).toBeTruthy()
    const left = within(harbor).getByRole('region', { name: 'Left out by the check' })
    expect(
      within(left).getByText('Added $3M ARR in one quarter by moving customers to usage-based pricing.')
    ).toBeTruthy()
    expect(within(left).getByText("A figure in it isn't in the facts this line rests on.")).toBeTruthy()
    expect(
      within(left).getByText(/The fact it rests on: Led the migration to usage-based pricing: added \$2\.4M ARR/)
    ).toBeTruthy()
    expect(within(resume).queryByText(/\$3M/)).toBeNull()

    // The job to skip, with its reason.
    const globex = screen.getByRole('region', { name: 'Group Product Manager, Logistics Platform at Globex' })
    expect(within(globex).getByText('Skip this one')).toBeTruthy()
    expect(within(globex).getByText(/nothing in your profile shows leading product managers/)).toBeTruthy()

    // Nothing was asked of Claude and nothing was written to the person's store.
    expect(json).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it('leaves the person a first-timer, and "Start with your own resume" goes back to the first step', async () => {
    const { rt } = newPerson()
    location.hash = '#/sample'
    await h1('A sample: Jordan Lee, a backend engineer, made up')
    const repo = createRepo(rt.store)
    expect(await repo.records.all()).toEqual([])
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
    expect(await repo.direction()).toBeNull()

    fireEvent.click(screen.getAllByRole('button', { name: 'Start with your own resume' })[0])
    await h1('Getting started')
    expect(location.hash).toBe('#/start')
  })

  it('stays the sample for a person who already has data: none of theirs is shown or mixed in', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't', addedAt: '2026-11-01' })
    await repo.records.put({
      id: 'mine',
      kind: 'skill',
      name: 'Basket weaving',
      updatedAt: '2026-11-01',
      prov: { sourceId: 's', quote: 'Basket weaving', review: 'confirmed' }
    })
    await repo.setDirection({ wants: '', limits: '', skipped: true })
    location.hash = '#/sample'
    render(<App boot={() => Promise.resolve(rt)} />)
    await h1('A sample: Jordan Lee, a backend engineer, made up')
    expect(screen.queryByText('Basket weaving')).toBeNull()
    expect((await repo.records.all()).map((r) => r.id)).toEqual(['mine'])
  })
})
