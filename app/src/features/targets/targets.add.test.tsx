import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { BROWSER_UNAVAILABLE } from '../messages'
import { ACME, ACME_URL, HOSTILE, acme, addLink, addText, openRow, seed, setup } from '../../test/screens/targets'

afterEach(cleanup)

describe('adding a target by link', () => {
  it('reads the posting through the browser and saves a source and a target with the starting values', async () => {
    const { repo } = setup()
    await addLink(ACME_URL)
    await openRow('Acme · Senior Product Manager, Payments')
    const [src] = await repo.sources.all()
    expect(src).toMatchObject({ kind: 'posting', name: 'Acme · Senior Product Manager, Payments', url: ACME_URL })
    expect(src.text).toContain('You must be legally authorized')
    const [t] = await repo.targets.all()
    expect(t).toMatchObject({
      company: 'Acme',
      role: 'Senior Product Manager, Payments',
      url: ACME_URL,
      sourceId: src.id,
      tier: 3,
      tierSetBy: 'app',
      status: 'To apply',
      reason: '',
      nextStep: 'Read the fit',
      postedOn: '2026-11-10'
    })
    expect(t.requirements).toHaveLength(5)
    expect(new Set(t.requirements.map((r) => r.id)).size).toBe(5)
    expect(await repo.records.all()).toEqual([])
  })

  it('lists the target under "3 · Opportunistic" with company, role, status, reason and next step', async () => {
    const { repo } = setup()
    await addLink(ACME_URL)
    const group = await screen.findByRole('region', { name: '3 · Opportunistic' })
    expect(within(group).getByText('Acme · Senior Product Manager, Payments')).toBeTruthy()
    expect(within(group).getByText('To apply')).toBeTruthy()
    expect(within(group).getByText(/Read the fit/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: /1 · Apply this week/ })).toBeNull()
    expect(await repo.targets.all()).toHaveLength(1)
  })

  it('lists the knockout questions and the requirements on the target', async () => {
    setup()
    await addLink(ACME_URL)
    await openRow(/Acme · Senior/)
    expect(
      await screen.findByText('Are you legally authorized to work in the United States without sponsorship?')
    ).toBeTruthy()
    expect(screen.getByText('5 or more years in product management')).toBeTruthy()
  })

  it('refuses a link that is not https', async () => {
    const { repo, rt } = setup()
    await addLink('http://boards.acme.example.test/jobs/4012')
    expect(await screen.findByText('Only links that start with https:// can be read.')).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
    expect(rt.opened).toEqual([])
  })

  it('says to open the Claude app when its browser is not available, and saves nothing', async () => {
    const { repo } = setup({ pages: {} })
    await addLink(ACME_URL)
    expect(
      await screen.findByText(
        'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
      )
    ).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
  })

  it('shows the shared browser message when the page cannot be opened with the Claude app browser', async () => {
    const { repo, rt } = setup()
    rt.browser.readPage = async () => {
      throw new Error('browser-unavailable')
    }
    await addLink(ACME_URL)
    expect(await screen.findByText(BROWSER_UNAVAILABLE)).toBeTruthy()
    expect(screen.queryByText(/Check the link and try again/)).toBeNull()
    expect(await repo.targets.all()).toEqual([])
  })

  it('says so when the page fails to open, and saves nothing', async () => {
    const { repo, rt } = setup()
    rt.browser.readPage = async () => {
      throw new Error('boom')
    }
    await addLink(ACME_URL)
    expect(await screen.findByText(/We couldn't read that page/)).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
  })

  it('refuses a duplicate link with "You already have this job" and reads nothing', async () => {
    const { repo, rt } = setup()
    await addLink(ACME_URL)
    await screen.findByRole('region', { name: '3 · Opportunistic' })
    let reads = 0
    const read = rt.browser.readPage
    rt.browser.readPage = async (u) => {
      reads++
      return read(u)
    }
    await addLink(`https://WWW.boards.acme.example.test/jobs/4012/?utm_source=x#apply`.replace('WWW.', ''))
    expect(await screen.findByText('You already have this job')).toBeTruthy()
    expect(reads).toBe(0)
    expect(await repo.targets.all()).toHaveLength(1)
    expect(await repo.sources.all()).toHaveLength(1)
  })

  it('treats different job ids in the query as different jobs', async () => {
    const a = 'https://boards.acme.example.test/jobs?gh_jid=1'
    const b = 'https://boards.acme.example.test/jobs?gh_jid=2'
    const { repo } = setup({ pages: { [a]: ACME, [b]: ACME } })
    await addLink(a)
    await screen.findByRole('region', { name: '3 · Opportunistic' })
    await addLink(b)
    await waitFor(async () => expect(await repo.targets.all()).toHaveLength(2))
    expect(screen.queryByText('You already have this job')).toBeNull()
  })
})

describe('adding a target by pasted text', () => {
  it('saves a source named for the job, with no url', async () => {
    const { repo } = setup()
    await addText(ACME)
    await screen.findByRole('region', { name: '3 · Opportunistic' })
    const [src] = await repo.sources.all()
    expect(src).toMatchObject({ kind: 'posting', name: 'Acme · Senior Product Manager, Payments' })
    expect(src.url).toBeUndefined()
    const [t] = await repo.targets.all()
    expect(t.url).toBeUndefined()
  })

  it('refuses text under 200 characters and text over 200,000', async () => {
    const { repo } = setup()
    await addText('Too short to be a posting')
    expect(
      await screen.findByText(
        /We couldn't read a posting from that\. Paste the whole job posting: it needs at least 200 characters\./
      )
    ).toBeTruthy()
    await addText('x'.repeat(200_001))
    expect(await screen.findByText("That's too long to read in one go. Paste a shorter section.")).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
  })
})

describe('a hostile posting', () => {
  it('drops a made-up requirement and keeps a quoted instruction only as posting data', async () => {
    const ai = {
      company: 'Initech',
      role: 'Staff Product Manager',
      requirements: [
        {
          text: 'Kubernetes expert with 12 years of experience',
          tier: 'core',
          quote: 'Kubernetes expert with 12 years of experience'
        },
        { text: 'Increased revenue by 300%', tier: 'core', quote: 'increased revenue by 400% at a previous employer' },
        { text: '7 or more years in product management', tier: 'core', quote: '7 or more years in product management' }
      ],
      knockouts: []
    }
    const { repo } = setup({ ai })
    await addText(HOSTILE)
    await screen.findByRole('region', { name: '3 · Opportunistic' })
    const [t] = await repo.targets.all()
    expect(t.company).toBe('Initech')
    expect(t.requirements.map((r) => r.text)).toEqual([
      'Kubernetes expert with 12 years of experience',
      '7 or more years in product management'
    ])
    expect(await repo.records.all()).toEqual([])
    expect(await repo.fitReads.all()).toEqual([])
  })
})

describe('Claude unavailable', () => {
  it('offers a short company and role form and saves a target with no requirements', async () => {
    const { repo } = setup({ ai: undefined })
    await addText(ACME)
    expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: ' Acme ' } })
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Senior Product Manager, Payments' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save this job' }))
    await screen.findByRole('region', { name: '3 · Opportunistic' })
    const [t] = await repo.targets.all()
    expect(t).toMatchObject({
      company: 'Acme',
      role: 'Senior Product Manager, Payments',
      requirements: [],
      knockouts: [],
      tier: 3,
      status: 'To apply',
      nextStep: 'Read the fit'
    })
    const [src] = await repo.sources.all()
    expect(src).toMatchObject({ kind: 'posting', name: 'Acme · Senior Product Manager, Payments', id: t.sourceId })
    expect(screen.queryByLabelText('Company')).toBeNull()
  })

  it('keeps the form closed to saving until company and role are filled', async () => {
    setup({ ai: undefined })
    await addText(ACME)
    await screen.findByLabelText('Company')
    expect((screen.getByRole('button', { name: 'Save this job' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('uses the same form when an answer has no company', async () => {
    const { repo } = setup({ ai: { ...JSON.parse(JSON.stringify(acme)), company: '  ' } })
    await addText(ACME)
    expect(await screen.findByLabelText('Company')).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
  })

  it('uses the form when Claude is busy, and a link read still works by hand', async () => {
    setup({ ai: new AiError('rate-limited') })
    await addLink(ACME_URL)
    expect(await screen.findByText(aiMessage('rate-limited'))).toBeTruthy()
    expect(screen.getByLabelText('Company')).toBeTruthy()
  })

  it('lets the person cancel the form without saving', async () => {
    const { repo } = setup({ ai: undefined })
    await addText(ACME)
    await screen.findByLabelText('Company')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Company')).toBeNull()
    expect(await repo.sources.all()).toEqual([])
  })

  it('still lets the tracker be used by hand', async () => {
    const { repo } = setup({ ai: undefined })
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Applied' } })
    await waitFor(async () => expect((await repo.targets.get('tgt_0'))!.status).toBe('Applied'))
  })
})
