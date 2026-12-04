import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError } from '../../ai/errors'
import { ACME_TEXT, setup } from '../../test/screens/fit'
import { READING, STEP_FAILED } from '../messages'
import { FIT_READ_DONE, POSTING_READ_DONE } from './copy'

afterEach(cleanup)

const said = () => screen.getByTestId('announcer').textContent

describe('the fit, for a screen reader (#67)', () => {
  it('says when Claude starts reading the fit and when it is done', async () => {
    const { mount } = await setup()
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
    expect(said()).toBe(READING)
    await screen.findByRole('heading', { name: /Apply|Skip this one/ })
    await waitFor(() => expect(said()).toBe(FIT_READ_DONE))
  })
  it('says when the read did not finish', async () => {
    const { mount } = await setup({ ai: new AiError('unavailable') })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
    await waitFor(() => expect(said()).toBe(STEP_FAILED))
  })
  it('says when a pasted posting is read', async () => {
    const { mount } = await setup({ target: { requirements: [], knockouts: [], location: undefined } })
    mount()
    fireEvent.change(await screen.findByLabelText('Paste the posting text'), { target: { value: ACME_TEXT } })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
    expect(said()).toBe(READING)
    await waitFor(() => expect(said()).toBe(POSTING_READ_DONE))
  })
  it('says Claude is reading only while it reads, not while an answer is saved (#126)', async () => {
    const { mount } = await setup()
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
    expect(screen.getByText(READING, { selector: '.hint' })).toBeTruthy()
    await screen.findByRole('heading', { name: /Apply|Skip this one/ })
    await waitFor(() => expect(screen.queryByText(READING, { selector: '.hint' })).toBeNull())
    // Change the work authorisation answer, then answer No to the question it asks again.
    fireEvent.click(screen.getByRole('button', { name: /^Change your answer: Are you authorized/ }))
    const dbs = within(screen.getByRole('region', { name: 'Deal-breakers, checked first' }))
    fireEvent.click(await dbs.findByRole('button', { name: /^No: / }))
    expect((screen.getByRole('button', { name: 'Read again' }) as HTMLButtonElement).disabled).toBe(true) // saving
    expect(screen.queryByText(READING, { selector: '.hint' })).toBeNull()
    await screen.findByRole('heading', { name: 'Skip this one' })
  })
})
