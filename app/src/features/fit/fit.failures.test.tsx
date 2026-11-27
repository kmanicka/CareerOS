import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo } from '../../model/repo'
import { RECORDS, TARGET } from '../../test/fixtures/fitFixtures'
import { SAVE_FAILED, fakeRuntime } from '../../test/builders'
import { ACME_SOURCE, ACME_TEXT, fresh, posting, readFit, setup } from '../../test/screens/fit'
import { NO_PROFILE, NOT_FOUND } from '../../domain/profile'
import { NO_REQUIREMENTS } from './copy'
import { readPastedPosting, runFit } from './fit'

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('when it cannot be read', () => {
  it('does not call Claude with no records, and points at the profile', async () => {
    const { mount, prompts, repo } = await setup({ records: false })
    mount()
    expect(await screen.findByText(NO_PROFILE)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Go to your profile' }).getAttribute('href')).toBe('#/profile')
    expect(screen.queryByRole('button', { name: 'Read the fit' })).toBeNull()
    expect(prompts).toEqual([])
    expect(await repo.fitReads.all()).toEqual([])
  })
  it('counts only rejected records as no profile', async () => {
    const { repo, mount, prompts } = await setup({ records: false })
    await repo.records.put(RECORDS[7])
    mount()
    expect(await screen.findByText(NO_PROFILE)).toBeTruthy()
    expect(prompts).toEqual([])
  })
  it('asks for the posting text when the job has no requirements, and reads it into the same job', async () => {
    const { mount, repo } = await setup({ target: { requirements: [], knockouts: [], location: undefined } })
    mount()
    expect(await screen.findByText(NO_REQUIREMENTS)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Paste the posting text'), { target: { value: ACME_TEXT } })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
    expect(await screen.findByRole('button', { name: 'Read the fit' })).toBeTruthy()
    const t = (await repo.targets.get('tgt_acme'))!
    expect(t.requirements.length).toBe(posting.requirements.length)
    expect(t).toMatchObject({ id: 'tgt_acme', company: 'Acme', role: 'Senior Product Manager, Payments' })
    expect((await repo.sources.get('src_acme'))!.text).toBe(ACME_TEXT)
    expect(await repo.targets.all()).toHaveLength(1)
  })
  it('refuses posting text that is too short and saves nothing', async () => {
    const { mount, repo } = await setup({ target: { requirements: [] } })
    mount()
    fireEvent.change(await screen.findByLabelText('Paste the posting text'), { target: { value: 'tiny' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
    expect(await screen.findByText(/at least 200 characters/)).toBeTruthy()
    expect((await repo.targets.get('tgt_acme'))!.requirements).toEqual([])
  })
  it.each(['unavailable', 'declined', 'rate-limited', 'too-long', 'failed'] as const)(
    'says so when Claude gives %s, and keeps the job as it was',
    async (code) => {
      const { mount, repo } = await setup({ ai: new AiError(code) })
      mount()
      fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
      expect(await screen.findByText(aiMessage(code))).toBeTruthy()
      expect(await repo.fitReads.all()).toEqual([])
      expect(await repo.targets.get('tgt_acme')).toMatchObject({ tier: 3, reason: '', nextStep: 'Read the fit' })
      expect(screen.getByRole('link', { name: 'Back to jobs' })).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Read the fit' }) as HTMLButtonElement).disabled).toBe(false)
    }
  )
  it('says so when an answer does not fit the expected shape', async () => {
    const { mount } = await setup({ ai: { nonsense: true } })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
    expect(await screen.findByText(aiMessage('failed'))).toBeTruthy()
  })
  it('shows a dismissible banner when the save fails and keeps the old read', async () => {
    const { mount, rt, repo } = await setup()
    mount()
    await readFit()
    const put = rt.store.put
    rt.store.put = async () => {
      throw new Error('offline')
    }
    fireEvent.click(screen.getByRole('button', { name: 'Read again' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(SAVE_FAILED)).toBeNull()
    rt.store.put = put
    expect(await repo.fitReads.all()).toHaveLength(1)
  })
  it('says the job is not here for an unknown id, with a way back', async () => {
    const { mount } = await setup({ target: null })
    mount('tgt_nope')
    expect(await screen.findByText(NOT_FOUND)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to jobs' }).getAttribute('href')).toBe('#/targets')
  })
})

describe('a change made while Claude is reading', () => {
  const edit = { tier: 1 as const, tierSetBy: 'person' as const, status: 'Applied' as const, contact: 'Sam' }
  it('keeps what the person set meanwhile, and still saves the read', async () => {
    const h: { repo?: ReturnType<typeof createRepo> } = {}
    const { repo, rt } = await setup({
      ai: async () => {
        h.repo = repo
        await repo.targets.put({ ...TARGET, ...edit })
        return fresh()
      }
    })
    h.repo = repo
    await runFit(repo, rt, 'tgt_acme')
    expect(await repo.targets.get('tgt_acme')).toMatchObject({ ...edit, reason: '', nextStep: 'Read the fit' })
    expect(await repo.fitReads.all()).toHaveLength(1)
  })
  it('saves nothing and does not throw when the job is removed meanwhile', async () => {
    let repoRef: ReturnType<typeof createRepo>
    const { repo, rt } = await setup({
      ai: async () => {
        await repoRef.targets.remove('tgt_acme')
        return fresh()
      }
    })
    repoRef = repo
    await expect(runFit(repo, rt, 'tgt_acme')).resolves.toBeUndefined()
    expect(await repo.fitReads.all()).toEqual([])
    expect(await repo.targets.all()).toEqual([])
  })
  it('keeps a status edit made while pasted posting text is read', async () => {
    let repoRef: ReturnType<typeof createRepo>
    const rt = fakeRuntime({
      ai: {
        readPosting: async () => {
          await repoRef.targets.put({ ...TARGET, requirements: [], status: 'Applied', contact: 'Sam' })
          return JSON.parse(JSON.stringify(posting))
        }
      }
    })
    const repo = createRepo(rt.store)
    repoRef = repo
    await repo.targets.put({ ...TARGET, requirements: [] })
    await repo.sources.put({ ...ACME_SOURCE, name: 'x' })
    await readPastedPosting(repo, rt, 'tgt_acme', ACME_TEXT)
    const t = (await repo.targets.get('tgt_acme'))!
    expect(t).toMatchObject({ status: 'Applied', contact: 'Sam', company: 'Acme' })
    expect(t.requirements.length).toBe(posting.requirements.length)
  })
})
