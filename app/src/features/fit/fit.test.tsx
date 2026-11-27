import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import type { FitAnswer } from '../../ai/tasks/assessFit'
import { createRepo } from '../../model/repo'
import type { Direction, Requirement, Target } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import posting from '../../../fixtures/ai/readPosting.acme.json'
import { App } from '../../App'
import { TargetsScreen } from '../targets'
import { RECORDS, TARGET } from '../../test/fixtures/fitFixtures'
import {
  NO_PROFILE,
  NO_REQUIREMENTS,
  NOT_FOUND,
  TargetScreen,
  nextStepFor,
  profileChanged,
  readPastedPosting,
  runFit
} from './index'
import { labelOf } from '../../domain/labels'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const SAVE_FAILED = "That didn't save. Check your connection and try again."
const ACME_TEXT = readFileSync(join(__dirname, '../../../fixtures/postings/acme-senior-pm.txt'), 'utf8')
const fresh = () => JSON.parse(JSON.stringify(answer)) as FitAnswer

interface Opts {
  ai?: unknown
  target?: Partial<Target> | null
  records?: boolean
  direction?: Direction
}
async function setup(o: Opts = {}) {
  const prompts: string[] = []
  const reply = 'ai' in o ? o.ai : fresh()
  const rt = localRuntime({
    ai: {
      assessFit: ((p: string) => {
        prompts.push(p)
        const r = typeof reply === 'function' ? (reply as (p: string) => unknown)(p) : reply
        if (r instanceof AiError) throw r
        return r
      }) as never,
      readPosting: JSON.parse(JSON.stringify(posting))
    }
  })
  const repo = createRepo(rt.store)
  if (o.target !== null) await repo.targets.put({ ...TARGET, ...o.target })
  if (o.records !== false) for (const r of RECORDS) await repo.records.put(r)
  if (o.direction) await repo.setDirection(o.direction)
  await repo.sources.put({
    id: 'src_acme',
    kind: 'posting',
    name: 'Acme · Senior Product Manager, Payments',
    text: 'old',
    addedAt: '2026-11-01T00:00:00.000Z'
  })
  const mount = (id = TARGET.id) => render(<TargetScreen repo={repo} rt={rt} targetId={id} />)
  return { rt, repo, prompts, mount }
}
const readFit = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
  await screen.findByRole('heading', { name: /Apply|Skip this one/ })
}

describe('reading the fit', () => {
  it('shows the verdict in words with the one-sentence reason', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: 'Apply, with a referral' })).toBeTruthy()
    expect(screen.getByText(answer.reason)).toBeTruthy()
  })
  it.each([
    ['apply', 'Apply'],
    ['apply-with-referral', 'Apply, with a referral'],
    ['skip', 'Skip this one']
  ] as const)('says %s as "%s"', async (verdict, words) => {
    const a = fresh()
    a.verdict = verdict
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: words })).toBeTruthy()
  })

  it('shows each requirement under its heading with its result label, and standard wording collapsed', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(within(screen.getByRole('region', { name: 'Must have' })).getByText('Partly')).toBeTruthy()
    const core = within(screen.getByRole('region', { name: 'Core' }))
    expect(core.getByText('You have this')).toBeTruthy()
    expect(core.getByText('Transferable')).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Also listed' })).getByText('Comfort with SQL and dashboards')
    ).toBeTruthy()
    // Standard wording is not counted or judged on screen until opened, and then it has no result.
    expect(screen.queryByText('Excellent communication skills')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Standard wording' }))
    expect(screen.getByText('Excellent communication skills')).toBeTruthy()
  })

  it('opens the records behind a requirement on click', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText(/Statement|Senior Product Manager, Monetization at Northwind Labs/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'What supports 5 or more years in product management' }))
    const list = screen.getByRole('list', { name: 'Records behind 5 or more years in product management' })
    expect(within(list).getByText(/Position: Senior Product Manager, Monetization at Northwind Labs/)).toBeTruthy()
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
  })

  it('shows a "New to you" item as plainly as the rest, with no records to open', async () => {
    const a = fresh()
    a.items[2] = {
      requirementId: 'req_payments',
      result: 'new',
      recordIds: [],
      note: 'Nothing in your profile shows payments software.'
    }
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    const core = within(screen.getByRole('region', { name: 'Core' }))
    expect(core.getByText('New to you')).toBeTruthy()
    expect(core.getByText('Nothing in your profile shows payments software.')).toBeTruthy()
    expect(core.queryByRole('button', { name: /What supports Experience shipping/ })).toBeNull()
  })

  it('lists at most three gaps under "Work on these", must-have and core first', async () => {
    const reqs: Requirement[] = [
      { id: 'l1', text: 'Listed one', tier: 'listed', quote: 'q' },
      { id: 'c1', text: 'Core one', tier: 'core', quote: 'q' },
      { id: 'c2', text: 'Core two', tier: 'core', quote: 'q' },
      { id: 'g1', text: 'Must one', tier: 'gate', quote: 'q' },
      { id: 'c3', text: 'Core three', tier: 'core', quote: 'q' }
    ]
    const a: FitAnswer = {
      items: reqs.map((r) => ({
        requirementId: r.id,
        result: r.id === 'g1' ? 'partly' : 'new',
        recordIds: r.id === 'g1' ? ['rec_person'] : [],
        note: ''
      })),
      gaps: ['l1', 'c1', 'c2', 'c3'],
      verdict: 'apply-with-referral',
      reason: 'Some of it fits.',
      nextStep: ''
    }
    const { mount } = await setup({ ai: a, target: { requirements: reqs } })
    mount()
    await readFit()
    const gaps = within(screen.getByRole('region', { name: 'Work on these' }))
    expect(gaps.getAllByRole('listitem').map((li) => li.textContent?.replace(/(Partly|New to you)$/, ''))).toEqual([
      'Must one ',
      'Core one ',
      'Core two '
    ])
  })

  it('shows no percentage, score or count out of a total anywhere', async () => {
    const a = fresh()
    a.reason = 'You are a 92% match, a high score.'
    a.items[1].note = 'You meet 3 of 5 years, a 60% match.'
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    expect(screen.queryByText(/%|score/i)).toBeNull()
    expect(screen.queryByText(/\d+ of \d+/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/%|\bscor|match rate|\bATS\b|\d+ of \d+/i)
    expect(screen.getByText('This looks worth applying to if someone there can refer you.')).toBeTruthy()
  })
})

describe('what it does to the job', () => {
  it('sets tier, reason and next step when the app set the tier', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    expect(await repo.targets.get('tgt_acme')).toMatchObject({
      tier: 2,
      tierSetBy: 'app',
      reason: answer.reason,
      nextStep: 'Find someone at Acme who can refer you'
    })
  })
  it('never overwrites a tier the person set, and offers only the reason', async () => {
    const { mount, repo } = await setup({
      target: { tier: 1, tierSetBy: 'person', reason: 'Mine', nextStep: 'Call Sam' }
    })
    mount()
    await readFit()
    expect(await repo.targets.get('tgt_acme')).toMatchObject({
      tier: 1,
      tierSetBy: 'person',
      reason: 'Mine',
      nextStep: 'Call Sam'
    })
    expect(screen.getByText(`Claude's read: ${answer.reason}`)).toBeTruthy()
  })
  it('does not offer a suggestion line when the app set the tier', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText(/Claude's read:/)).toBeNull()
  })
  it('sets the tier for each verdict', async () => {
    for (const [verdict, tier] of [
      ['apply', 1],
      ['apply-with-referral', 2],
      ['skip', 4]
    ] as const) {
      const a = fresh()
      a.verdict = verdict
      const { repo, rt } = await setup({ ai: a })
      await runFit(repo, rt, 'tgt_acme')
      expect((await repo.targets.get('tgt_acme'))!.tier).toBe(tier)
    }
  })
  it('applies the next-step rules', () => {
    expect(nextStepFor('apply-with-referral', 'Acme', 'Email the recruiter')).toBe(
      'Find someone at Acme who can refer you'
    )
    expect(nextStepFor('apply-with-referral', 'Acme', 'Find someone at Acme in payments')).toBe(
      'Find someone at Acme in payments'
    )
    expect(nextStepFor('apply-with-referral', 'Acme', '')).toBe('Find someone at Acme who can refer you')
    expect(nextStepFor('skip', 'Acme', 'Apply anyway')).toBe('Nothing to do')
    expect(nextStepFor('apply', 'Acme', '')).toBe('Tailor your resume and apply')
    expect(nextStepFor('apply', 'Acme', 'Send it Friday')).toBe('Send it Friday')
  })
  it('keeps the next step in Claude\'s words for apply, and "Nothing to do" for skip', async () => {
    const a = fresh()
    a.verdict = 'skip'
    const { repo, rt } = await setup({ ai: a })
    await runFit(repo, rt, 'tgt_acme')
    expect((await repo.targets.get('tgt_acme'))!.nextStep).toBe('Nothing to do')
  })
})

describe('what Claude is sent', () => {
  it('never sends a rejected record, and sends unreviewed ones', async () => {
    const { mount, prompts } = await setup()
    mount()
    await readFit()
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).not.toContain('Kubernetes')
    expect(prompts[0]).toContain('rec_pos_senior')
  })
  it('sends what the person wants when they said', async () => {
    const { mount, prompts } = await setup({
      direction: { wants: 'Payments work', limits: 'No relocation', skipped: false }
    })
    mount()
    await readFit()
    expect(prompts[0]).toContain('Limits: No relocation')
  })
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

describe('re-reading', () => {
  it('keeps the previous read and shows the latest with its date', async () => {
    const first = fresh()
    first.verdict = 'skip'
    let n = 0
    const { mount, repo } = await setup({ ai: () => (n++ === 0 ? first : fresh()) })
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: 'Skip this one' })).toBeTruthy()
    expect(screen.getByText(/^Read on /)).toBeTruthy()
    await new Promise((r) => setTimeout(r, 5))
    fireEvent.click(screen.getByRole('button', { name: 'Read again' }))
    await screen.findByRole('heading', { name: 'Apply, with a referral' })
    expect((await repo.fitReads.all()).map((f) => f.verdict).sort()).toEqual(['apply-with-referral', 'skip'])
  })
  it('notes when the profile has changed since the read', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText('Your profile has changed since this read.')).toBeNull()
    cleanup()
    await repo.records.put({ ...RECORDS[5], updatedAt: new Date(Date.now() + 60_000).toISOString() })
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
  })
  it('notes a change when a record the read rests on is rejected or removed, and stops listing it as support', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    const fit = (await repo.fitReads.all())[0]
    const cited = fit.items.flatMap((i) => i.recordIds)[0]
    const rec = (await repo.records.get(cited))!
    cleanup()
    // rejected, with the old time kept, so only the rejection can show the change
    await repo.records.put({ ...rec, prov: { ...rec.prov, review: 'rejected' } })
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
    for (const b of screen.queryAllByRole('button', { name: /^What supports/ })) fireEvent.click(b)
    expect(
      screen.queryAllByRole('list', { name: /^Records behind/ }).some((l) => l.textContent?.includes(labelOf(rec)))
    ).toBe(false)
    cleanup()
    await repo.records.remove(cited)
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
  })
  it('profileChanged is true for a cited record that is missing or rejected', () => {
    const fit = {
      createdAt: '2027-01-01T00:00:00.000Z',
      items: [{ requirementId: 'r', result: 'met' as const, recordIds: ['rec_skill_sql'], note: '' }]
    }
    expect(profileChanged(RECORDS, fit)).toBe(false)
    expect(
      profileChanged(
        RECORDS.filter((r) => r.id !== 'rec_skill_sql'),
        fit
      )
    ).toBe(true)
    expect(
      profileChanged(
        RECORDS.map((r) => (r.id === 'rec_skill_sql' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r)),
        fit
      )
    ).toBe(true)
  })
  it('shows the stored read when the screen is opened again', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    cleanup()
    mount()
    expect(await screen.findByRole('heading', { name: 'Apply, with a referral' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Read the fit' })).toBeNull()
  })
})

describe('getting there', () => {
  it('links a job row to its screen', async () => {
    const { repo, rt } = await setup()
    render(<TargetsScreen repo={repo} rt={rt} />)
    // The row's title is the link; its chevron opens the inline editor.
    expect(
      (await screen.findByRole('link', { name: 'Acme · Senior Product Manager, Payments' })).getAttribute('href')
    ).toBe('#/targets/tgt_acme')
    expect(
      screen.getByRole('button', { name: 'Edit Acme · Senior Product Manager, Payments' }).getAttribute('aria-expanded')
    ).toBe('false')
  })
  it('opens at #/targets/<id> from the app, and its back link goes to the list', async () => {
    location.hash = '#/targets/tgt_unknown'
    const { repo, rt } = await setup()
    await repo.sources.put({
      id: 'src_any',
      kind: 'typed',
      name: 'Typed by you',
      text: 'x',
      addedAt: '2026-11-01T00:00:00.000Z'
    }) // not a first run
    render(<App boot={() => Promise.resolve(rt)} />)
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
    const rt = localRuntime({
      ai: {
        readPosting: (async () => {
          await repoRef.targets.put({ ...TARGET, requirements: [], status: 'Applied', contact: 'Sam' })
          return JSON.parse(JSON.stringify(posting))
        }) as never
      }
    })
    const repo = createRepo(rt.store)
    repoRef = repo
    await repo.targets.put({ ...TARGET, requirements: [] })
    await repo.sources.put({
      id: 'src_acme',
      kind: 'posting',
      name: 'x',
      text: 'old',
      addedAt: '2026-11-01T00:00:00.000Z'
    })
    await readPastedPosting(repo, rt, 'tgt_acme', ACME_TEXT)
    const t = (await repo.targets.get('tgt_acme'))!
    expect(t).toMatchObject({ status: 'Applied', contact: 'Sam', company: 'Acme' })
    expect(t.requirements.length).toBe(posting.requirements.length)
  })
})
