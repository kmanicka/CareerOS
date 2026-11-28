import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { aiMessage } from '../../ai/errors'
import { createRepo, type Repo } from '../../model/repo'
import { AiError } from '../../runtime/types'
import { localRuntime, type LocalSeed } from '../../runtime/local'
import resumeAnswer from '../../../fixtures/ai/readResume.jordan.json'
import postingAnswer from '../../../fixtures/ai/readPosting.acme.json'
import { TargetScreen } from '../fit'
import { FirstRun } from './index'

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/start'
})

const fx = (n: string) => readFileSync(join(__dirname, '../../../fixtures', n), 'utf8')
const RESUME = fx('jordan/resume.txt')
const POSTING = fx('postings/acme-senior-pm.txt')
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const GOOD: LocalSeed['ai'] = { readResume: clone(resumeAnswer), readPosting: clone(postingAnswer) }
const DOWN: LocalSeed['ai'] = { readResume: new AiError('unavailable'), readPosting: new AiError('unavailable') }

function open(ai: LocalSeed['ai'] = GOOD, seed?: (repo: Repo) => Promise<void>) {
  const rt = localRuntime({ ai })
  const repo = createRepo(rt.store)
  const added: string[] = []
  const mount = () => render(<FirstRun repo={repo} rt={rt} onAdded={(id) => added.push(id)} />)
  return (seed ? seed(repo) : Promise.resolve()).then(async () => {
    const view = mount()
    // The flow reads the data before it knows which step to show.
    await waitFor(() => {
      if (location.hash !== '#/start') return
      screen.getByRole('heading', { level: 1 })
    })
    return { rt, repo, added, ...view }
  })
}
const h1 = () => screen.findByRole('heading', { level: 1 })
const D = { wants: '', limits: '', skipped: true }
const paste = (label: string, text: string, button: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: button }))
}

describe('first run', () => {
  it('opens on step one with the stepper and the calm sentence', async () => {
    await open()
    expect((await h1()).textContent).toBe('What are you looking for?')
    const steps = within(screen.getByRole('list', { name: 'Progress' })).getAllByRole('listitem')
    expect(steps.map((s) => s.textContent?.replace(/^\d/, ''))).toEqual([
      'What are you looking for?',
      'Add your resume',
      'Add one job'
    ])
    expect(steps[0].getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('This takes about ten minutes. You can stop and come back.')).toBeTruthy()
    expect(
      screen.getByText(/Built first for tech professionals in the US: English-language resumes on US Letter pages/)
    ).toBeTruthy()
    expect(screen.getByLabelText('What kind of role do you want next?')).toBeTruthy()
    expect(screen.getByLabelText("Anything you won't accept? (pay, location, hours)")).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeTruthy()
  })

  it('Continue saves what was written and moves to step two', async () => {
    const { repo } = await open()
    fireEvent.change(screen.getByLabelText('What kind of role do you want next?'), {
      target: { value: 'Product lead' }
    })
    fireEvent.change(screen.getByLabelText("Anything you won't accept? (pay, location, hours)"), {
      target: { value: 'No travel' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(async () => expect((await h1()).textContent).toBe('Add your resume'))
    expect(await repo.direction()).toEqual({ wants: 'Product lead', limits: 'No travel', skipped: false })
  })

  it('Skip for now records the direction as skipped and moves on', async () => {
    const { repo } = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    await waitFor(async () => expect((await h1()).textContent).toBe('Add your resume'))
    expect(await repo.direction()).toEqual({ wants: '', limits: '', skipped: true })
  })

  it.each([
    ['direction only', async (r: Repo) => r.setDirection(D), 'Add your resume'],
    [
      'direction and a resume source',
      async (r: Repo) => {
        await r.setDirection(D)
        await r.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't', addedAt: 'x' })
      },
      'Add one job'
    ],
    [
      'a record but no direction',
      async (r: Repo) =>
        r.records.put({
          id: 'k',
          kind: 'skill',
          name: 'SQL',
          updatedAt: 'x',
          prov: { sourceId: 's', quote: 'SQL', review: 'confirmed' }
        }),
      'What are you looking for?'
    ]
  ])('resumes at the first step not done: %s', async (_n, seed, heading) => {
    await open(GOOD, seed)
    expect((await h1()).textContent).toBe(heading)
  })

  it('goes to Today when every step is already done', async () => {
    await open(GOOD, async (r) => {
      await r.setDirection(D)
      await r.records.put({
        id: 'k',
        kind: 'skill',
        name: 'SQL',
        updatedAt: 'x',
        prov: { sourceId: 's', quote: 'SQL', review: 'confirmed' }
      })
      await r.targets.put({
        id: 't',
        sourceId: 's',
        company: 'A',
        role: 'B',
        requirements: [],
        knockouts: [],
        tier: 3,
        tierSetBy: 'app',
        reason: '',
        nextStep: 'n',
        status: 'To apply',
        addedAt: 'x'
      })
    })
    await waitFor(() => expect(location.hash).toBe('#/today'))
  })

  it('Set up later records the direction as skipped, remembers it, and goes to Today from any step', async () => {
    const { repo } = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Set up later' }))
    await waitFor(() => expect(location.hash).toBe('#/today'))
    expect(await repo.direction()).toEqual({ wants: '', limits: '', skipped: true })
    expect(await repo.meta.get('setup')).toMatchObject({ dismissed: true })
  })

  it('Set up later keeps a direction already answered', async () => {
    const { repo } = await open(GOOD, (r) => r.setDirection({ wants: 'Lead', limits: '', skipped: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Set up later' }))
    await waitFor(() => expect(location.hash).toBe('#/today'))
    expect(await repo.direction()).toEqual({ wants: 'Lead', limits: '', skipped: false })
  })

  describe('with Claude', () => {
    it('reads a pasted resume, then a pasted job, then lands on the job', async () => {
      const { repo, added } = await open()
      fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
      await waitFor(async () => expect((await h1()).textContent).toBe('Add your resume'))
      paste('Paste your resume', RESUME, 'Read pasted text')
      await waitFor(async () => expect((await h1()).textContent).toBe('Add one job'))
      expect((await repo.records.all()).length).toBeGreaterThan(5)
      paste('Paste the job posting', POSTING, 'Read pasted posting')
      await waitFor(() => expect(added).toHaveLength(1))
      const [t] = await repo.targets.all()
      expect(t.company).toBe('Acme')
      expect(added[0]).toBe(t.id)
      expect(location.hash).toBe(`#/targets/${t.id}`)
    })
  })

  describe('when Claude suggests something the resume does not say', () => {
    it('stays on step two, says how many were left out, and offers to add them by hand', async () => {
      const answer = clone(resumeAnswer) as { records: Record<string, unknown>[] }
      answer.records.push({ kind: 'skill', name: 'Kubernetes', prov: { quote: 'SQL' } })
      const { repo } = await open({ ...GOOD, readResume: answer as never }, (r) => r.setDirection(D))
      paste('Paste your resume', RESUME, 'Read pasted text')
      expect(await screen.findByText(/1 was left out because its words aren't in your resume\./)).toBeTruthy()
      expect((await h1()).textContent).toBe('Add your resume')
      expect(JSON.stringify(await repo.records.all())).not.toContain('Kubernetes')
      expect(screen.getByRole('button', { name: 'Add by hand' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      await waitFor(async () => expect((await h1()).textContent).toBe('Add one job'))
    })
  })

  describe('without Claude', () => {
    it('step two shows the notice and can be done by hand', async () => {
      const { repo } = await open(DOWN, (r) => r.setDirection(D))
      paste('Paste your resume', RESUME, 'Read pasted text')
      expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
      // Claude could not read it, so the person adds a fact by hand.
      const kinds = Array.from((await screen.findByLabelText('Kind')).querySelectorAll('option')).map(
        (o) => o.textContent
      )
      expect(kinds).toEqual(expect.arrayContaining(['Achievement', 'Link']))
      fireEvent.change(await screen.findByLabelText('Kind'), { target: { value: 'Skill' } })
      fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Product strategy' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      const next = await screen.findByRole('button', { name: 'Continue' })
      expect((await repo.records.all()).map((r) => r.kind)).toContain('skill')
      fireEvent.click(next)
      await waitFor(async () => expect((await h1()).textContent).toBe('Add one job'))
    })

    it('step three shows the notice and takes company and role by hand', async () => {
      const { repo, added } = await open(DOWN, async (r) => {
        await r.setDirection(D)
        await r.records.put({
          id: 'k',
          kind: 'skill',
          name: 'SQL',
          updatedAt: 'x',
          prov: { sourceId: 's', quote: 'SQL', review: 'confirmed' }
        })
      })
      expect((await h1()).textContent).toBe('Add one job')
      paste('Paste the job posting', POSTING, 'Read pasted posting')
      expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
      fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Acme' } })
      fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Senior Product Manager' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save this job' }))
      await waitFor(() => expect(added).toHaveLength(1))
      expect(await repo.targets.all()).toHaveLength(1)
      expect(location.hash).toBe(`#/targets/${added[0]}`)
    })
  })
})

describe('landing on the job after step three', () => {
  const answers = (calls: { fit: number }): LocalSeed['ai'] => ({
    assessFit: (prompt: string) => {
      calls.fit++
      const ids = [...prompt.matchAll(/^\[(req_[^\]]+)\]/gm)].map((m) => m[1])
      const rec = /^\[(rec_[^\]]+)\] skill: SQL$/m.exec(prompt)![1]
      return {
        items: ids.map((requirementId) => ({
          requirementId,
          result: 'met',
          recordIds: [rec],
          note: 'SQL is on your skills list.'
        })),
        gaps: [],
        verdict: 'apply',
        reason: 'You have the background for this.',
        nextStep: 'Tailor your resume and apply'
      }
    }
  })
  async function seeded(calls: { fit: number }) {
    const rt = localRuntime({ ai: answers(calls) })
    const repo = createRepo(rt.store)
    await repo.records.put({
      id: 'rec_sql',
      kind: 'skill',
      name: 'SQL',
      updatedAt: 'x',
      prov: { sourceId: 's', quote: 'SQL', review: 'confirmed' }
    })
    await repo.targets.put({
      id: 'tgt_1',
      sourceId: 's2',
      company: 'Acme',
      role: 'Product lead',
      requirements: [{ id: 'req_1', text: 'Comfort with SQL', tier: 'core', quote: 'SQL' }],
      knockouts: [],
      tier: 3,
      tierSetBy: 'app',
      reason: '',
      nextStep: 'Read the fit',
      status: 'To apply',
      addedAt: 'x'
    })
    return { rt, repo }
  }

  it('starts the fit read by itself, once, and offers "Write resume"', async () => {
    const calls = { fit: 0 }
    const { rt, repo } = await seeded(calls)
    const { rerender } = render(<TargetScreen repo={repo} rt={rt} targetId="tgt_1" firstRun />)
    expect(await screen.findByRole('button', { name: 'Write resume' })).toBeTruthy()
    expect(calls.fit).toBe(1)
    rerender(<TargetScreen repo={repo} rt={rt} targetId="tgt_1" firstRun />)
    await new Promise((r) => setTimeout(r, 30))
    expect(calls.fit).toBe(1)
  })

  it('does not read by itself when asked for nothing', async () => {
    const calls = { fit: 0 }
    const { rt, repo } = await seeded(calls)
    render(<TargetScreen repo={repo} rt={rt} targetId="tgt_1" />)
    expect(await screen.findByRole('button', { name: 'Read the fit' })).toBeTruthy()
    await new Promise((r) => setTimeout(r, 30))
    expect(calls.fit).toBe(0)
  })

  it('does not read when there is no profile to read against', async () => {
    const calls = { fit: 0 }
    const { rt, repo } = await seeded(calls)
    await repo.records.remove('rec_sql')
    render(<TargetScreen repo={repo} rt={rt} targetId="tgt_1" firstRun />)
    await screen.findByText(/Add your resume first/)
    expect(calls.fit).toBe(0)
  })
})
