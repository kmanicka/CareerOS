import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo, type Repo } from '../../model/repo'
import type { Target } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import acme from '../../../fixtures/ai/readPosting.acme.json'
import { BROWSER_UNAVAILABLE } from '../messages'
import { TargetsScreen, normalizeUrl, sortTargets } from './index'

afterEach(cleanup)

const fx = (n: string) => readFileSync(join(__dirname, '../../../fixtures/postings', n), 'utf8')
const ACME = fx('acme-senior-pm.txt')
const HOSTILE = fx('hostile.txt')
const ACME_URL = 'https://boards.acme.example.test/jobs/4012'
const SAVE_FAILED = "That didn't save. Check your connection and try again."
const TODAY = new Date('2026-11-26T12:00:00Z')

function setup(o: { ai?: unknown; pages?: Record<string, string>; seed?: Target[]; failPuts?: boolean } = {}) {
  const ai = 'ai' in o ? o.ai : JSON.parse(JSON.stringify(acme))
  const rt = localRuntime({
    ai: ai === undefined ? {} : { readPosting: ai as any },
    pages: o.pages ?? { [ACME_URL]: ACME }
  })
  const repo = createRepo(rt.store)
  const mount = () => render(<TargetsScreen repo={repo} rt={rt} today={() => TODAY} />)
  const view = mount()
  // The screen reads the store when it opens, so a test that seeds records opens it again.
  remount = () => {
    view.unmount()
    mount()
  }
  return { rt, repo, ...view }
}
let remount = () => {}
async function seed(repo: Repo, ts: Partial<Target>[]) {
  for (const [i, t] of ts.entries()) {
    await repo.targets.put({
      id: `tgt_${i}`,
      sourceId: `src_${i}`,
      company: 'Acme',
      role: 'Role',
      requirements: [],
      knockouts: [],
      tier: 3,
      tierSetBy: 'app',
      reason: '',
      nextStep: 'Read the fit',
      status: 'To apply',
      addedAt: `2026-11-0${i + 1}T00:00:00.000Z`,
      ...t
    })
  }
  remount()
}
const target = (id: string, over: Partial<Target> = {}): Target => ({
  id,
  sourceId: `src_${id}`,
  company: 'Acme',
  role: 'Role',
  requirements: [],
  knockouts: [],
  tier: 3,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Read the fit',
  status: 'To apply',
  addedAt: '2026-11-01T00:00:00.000Z',
  ...over
})
// The add form sits behind "Add job" once there are jobs.
const openAdd = async () => {
  await waitFor(() => {
    if (!screen.queryByLabelText('Add a job link') && !screen.queryByRole('button', { name: 'Add job' }))
      throw new Error('not ready')
  })
  const b = screen.queryByRole('button', { name: 'Add job' })
  if (b) fireEvent.click(b)
}
const addLink = async (url: string) => {
  await openAdd()
  fireEvent.change(await screen.findByLabelText('Add a job link'), { target: { value: url } })
  fireEvent.click(screen.getByRole('button', { name: 'Read job link' }))
}
const addText = async (text: string) => {
  await openAdd()
  fireEvent.change(await screen.findByLabelText('Paste the job posting'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
}
// A row's title is a link to the job; its chevron button, named "Edit <title>", opens the inline editor.
const openRow = async (title: string | RegExp) => {
  const has = (n: string) => (typeof title === 'string' ? n.includes(title) : title.test(n))
  await screen.findByText((_, el) => el?.classList.contains('entry-title') === true && has(el.textContent ?? ''))
  const row = screen
    .getAllByRole('button')
    .find((b) => b.hasAttribute('aria-expanded') && has(b.getAttribute('aria-label') ?? ''))!
  fireEvent.click(row)
}

describe('sortTargets', () => {
  it('orders by tier, then status order, then newest first', () => {
    const ts = [
      target('a', { tier: 2, status: 'Applied' }),
      target('b', { tier: 1, status: 'Skipped' }),
      target('c', { tier: 1, status: 'To apply', addedAt: '2026-11-01T00:00:00.000Z' }),
      target('d', { tier: 1, status: 'To apply', addedAt: '2026-11-05T00:00:00.000Z' }),
      target('e', { tier: 1, status: 'Interviewing' }),
      target('f', { tier: 2, status: 'To apply' })
    ]
    expect(sortTargets(ts).map((t) => t.id)).toEqual(['d', 'c', 'e', 'b', 'f', 'a'])
    expect(ts.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
  it('puts every status in the stated order', () => {
    const order = [
      'To apply',
      'Applied',
      'Recruiter screen',
      'Interviewing',
      'Offer',
      'Rejected',
      'Withdrawn',
      'Skipped'
    ] as const
    const ts = [...order].reverse().map((s) => target(s, { status: s }))
    expect(sortTargets(ts).map((t) => t.status)).toEqual([...order])
  })
})

describe('normalizeUrl', () => {
  it('ignores case, www, trailing slash, fragment and query, except job ids', () => {
    const n = normalizeUrl
    expect(n('https://WWW.Acme.example.test/jobs/1/?utm=x#top')).toBe(n('https://acme.example.test/jobs/1'))
    expect(n('https://acme.example.test/jobs?gh_jid=1')).not.toBe(n('https://acme.example.test/jobs?gh_jid=2'))
    expect(n('https://acme.example.test/jobs?jobId=1&utm=x')).toBe(n('https://acme.example.test/jobs?utm=y&jobId=1'))
    expect(n('https://acme.example.test/jobs?job_id=1')).not.toBe(n('https://acme.example.test/jobs?job_id=2'))
    expect(n('https://acme.example.test/jobs?id=1')).not.toBe(n('https://acme.example.test/jobs?id=2'))
    expect(n('https://acme.example.test/jobs?ref=1')).toBe(n('https://acme.example.test/jobs'))
  })
})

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

describe('the list comes first', () => {
  it('keeps the add form behind "Add job" once there are jobs, and closes it after a job is added', async () => {
    const { repo } = setup()
    expect(await screen.findByLabelText('Add a job link')).toBeTruthy() // no jobs yet: the form is open
    expect(screen.queryByRole('button', { name: 'Add job' })).toBeNull()
    await addLink(ACME_URL)
    await waitFor(async () => expect(await repo.targets.all()).toHaveLength(1))
    expect(await screen.findByRole('button', { name: 'Add job' })).toBeTruthy()
    expect(screen.queryByLabelText('Add a job link')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add job' }))
    expect(screen.getByLabelText('Add a job link')).toBeTruthy()
  })
  it('does not say "Claude is reading" while a row edit saves', async () => {
    const { repo } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    fireEvent.click(await screen.findByRole('button', { name: 'Add job' }))
    await openRow('Globex · GPM')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Applied' } })
    expect(screen.queryByText('Claude is reading. This can take a minute.')).toBeNull()
    expect((screen.getByRole('button', { name: 'Read job link' }) as HTMLButtonElement).disabled).toBe(true) // empty field, not busy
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

describe('the list', () => {
  it('groups by tier with the exact headings, hides empty tiers, and sorts within a tier', async () => {
    const { repo } = setup()
    await seed(repo, [
      { company: 'Globex', role: 'GPM', tier: 2, status: 'Applied' },
      { company: 'Initech', role: 'Staff PM', tier: 1, status: 'To apply' },
      { company: 'Northwind', role: 'PM', tier: 4, status: 'To apply' },
      { company: 'Fabrikam', role: 'Lead PM', tier: 2, status: 'To apply' }
    ])
    const heads = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)
    expect(heads).toEqual(['1 · Apply this week', '2 · Next 2 weeks', '4 · Deprioritize'])
    const two = screen.getByRole('region', { name: '2 · Next 2 weeks' })
    const titles = [...two.querySelectorAll('.entry-title')].map((e) => e.textContent)
    expect(titles).toEqual(['Fabrikam · Lead PM', 'Globex · GPM'])
  })

  it('shows a reason and a next step on each row', async () => {
    const { repo } = setup()
    await seed(repo, [
      { company: 'Brightpath', role: 'PM', reason: 'The core skills line up', nextStep: 'Ask for a referral' }
    ])
    expect(await screen.findByText(/The core skills line up/)).toBeTruthy()
    expect(screen.getByText(/Ask for a referral/)).toBeTruthy()
  })

  it('notes a posting over 21 days old, quietly, and not a newer one', async () => {
    const { repo } = setup()
    await seed(repo, [
      { company: 'Globex', role: 'Old', postedOn: '2026-11-01' },
      { company: 'Initech', role: 'New', postedOn: '2026-11-10' },
      { company: 'Acme', role: 'Edge', postedOn: '2026-11-05' }
    ])
    await screen.findByText('Globex · Old')
    expect(screen.getAllByText('Posted over 3 weeks ago')).toHaveLength(1)
    expect(screen.getByText('Globex · Old').closest('.entry')!.textContent).toContain('Posted over 3 weeks ago')
  })

  it('shows an empty state with no targets', async () => {
    setup()
    expect(await screen.findByText('No jobs yet')).toBeTruthy()
  })

  it('shows the posting link as a button only for https, and opens it through the app', async () => {
    const { repo, rt } = setup()
    await seed(repo, [
      { company: 'Globex', role: 'A', url: 'https://globex.example.test/jobs/1' },
      { company: 'Initech', role: 'B', url: 'javascript:alert(1)' }
    ])
    await openRow('Globex · A')
    fireEvent.click(screen.getByRole('button', { name: 'Open the posting for Globex · A' }))
    expect(rt.opened).toEqual(['https://globex.example.test/jobs/1'])
    await openRow('Initech · B')
    expect(screen.queryByRole('button', { name: 'Open the posting for Initech · B' })).toBeNull()
    // The only link is the one to the job's own screen; the posting is never a link.
    expect(document.querySelector('a:not([href^="#/targets/"])')).toBeNull()
  })

  it('shows text from a posting as text, not markup', async () => {
    const { repo } = setup()
    await seed(repo, [{ company: '<b>Acme</b>', role: '<img src=x>', reason: '<script>1</script>' }])
    await screen.findByText('<b>Acme</b> · <img src=x>')
    expect(document.querySelector('b, img, script')).toBeNull()
  })
})

describe('editing in place', () => {
  it('saves a tier choice with one write and marks it as set by the person', async () => {
    const { repo, rt } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    let puts = 0
    const put = rt.store.put
    rt.store.put = async (c, id, d) => {
      puts++
      return put(c, id, d)
    }
    fireEvent.change(screen.getByLabelText('Tier'), { target: { value: '1 · Apply this week' } })
    await screen.findByRole('region', { name: '1 · Apply this week' })
    expect(puts).toBe(1)
    expect(await repo.targets.get('tgt_0')).toMatchObject({ tier: 1, tierSetBy: 'person' })
    expect(screen.queryByRole('region', { name: '3 · Opportunistic' })).toBeNull()
  })

  it('saves status, reason, next step and contact on blur, once each, not on every key', async () => {
    const { repo, rt } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    let puts = 0
    const put = rt.store.put
    rt.store.put = async (c, id, d) => {
      puts++
      return put(c, id, d)
    }
    for (const [label, value] of [
      ['Reason', 'Strong fit on the core skills'],
      ['Next step', 'Email the recruiter'],
      ['Contact', 'Sam at Globex']
    ] as const) {
      const input = screen.getByLabelText(label)
      fireEvent.change(input, { target: { value: value.slice(0, 5) } })
      fireEvent.change(input, { target: { value } })
      expect(puts).toBe(['Reason', 'Next step', 'Contact'].indexOf(label))
      fireEvent.blur(input)
      await waitFor(() => expect(puts).toBe(['Reason', 'Next step', 'Contact'].indexOf(label) + 1))
      await waitFor(() =>
        expect((screen.getByLabelText(label) as HTMLInputElement).closest('fieldset')!.disabled).toBe(false)
      )
    }
    expect(await repo.targets.get('tgt_0')).toMatchObject({
      reason: 'Strong fit on the core skills',
      nextStep: 'Email the recruiter',
      contact: 'Sam at Globex',
      tier: 3,
      tierSetBy: 'app'
    })
  })

  it('does not write when a field is left unchanged', async () => {
    const { repo, rt } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    let puts = 0
    const put = rt.store.put
    rt.store.put = async (c, id, d) => {
      puts++
      return put(c, id, d)
    }
    fireEvent.blur(screen.getByLabelText('Reason'))
    fireEvent.blur(screen.getByLabelText('Next step'))
    await new Promise((r) => setTimeout(r, 20))
    expect(puts).toBe(0)
  })

  it('disables the row while its edit is saving', async () => {
    const { repo, rt } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    let release: () => void = () => {}
    const put = rt.store.put
    rt.store.put = (c, id, d) =>
      new Promise<void>((res) => {
        release = () => res(put(c, id, d))
      })
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Applied' } })
    await waitFor(() =>
      expect((screen.getByLabelText('Reason').closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true)
    )
    expect((screen.getByRole('button', { name: 'Remove Globex · GPM' }) as HTMLButtonElement).disabled).toBe(true)
    release()
    await waitFor(() =>
      expect((screen.getByLabelText('Reason').closest('fieldset') as HTMLFieldSetElement).disabled).toBe(false)
    )
    expect((await repo.targets.get('tgt_0'))!.status).toBe('Applied')
  })

  it('shows a dismissible banner when a save fails and shows what is stored', async () => {
    const { repo, rt } = setup()
    await seed(repo, [{ company: 'Globex', role: 'GPM' }])
    await openRow('Globex · GPM')
    const put = rt.store.put
    rt.store.put = async () => {
      throw new Error('offline')
    }
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Applied' } })
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('To apply')
    expect((screen.getByLabelText('Reason').closest('fieldset') as HTMLFieldSetElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(SAVE_FAILED)).toBeNull()
    rt.store.put = put
    expect((await repo.targets.get('tgt_0'))!.status).toBe('To apply')
  })

  it('shows the same banner when adding a target fails to save, and leaves nothing half-saved', async () => {
    const { repo, rt } = setup()
    const put = rt.store.put
    rt.store.put = async (c, id, d) => {
      if (c === 'targets') throw new Error('offline')
      return put(c, id, d)
    }
    await addLink(ACME_URL)
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await repo.sources.all()).toEqual([])
  })
})

describe('removing a target', () => {
  async function withEverything() {
    const t = setup()
    await seed(t.repo, [
      { company: 'Globex', role: 'GPM' },
      { company: 'Initech', role: 'PM' }
    ])
    await t.repo.sources.put({ id: 'src_0', kind: 'posting', name: 'Globex · GPM', text: 'x', addedAt: 'x' })
    await t.repo.sources.put({ id: 'src_1', kind: 'posting', name: 'Initech · PM', text: 'x', addedAt: 'x' })
    await t.repo.fitReads.put({
      id: 'fit_0',
      targetId: 'tgt_0',
      items: [],
      gaps: [],
      verdict: 'apply',
      reason: '',
      createdAt: 'x'
    })
    await t.repo.fitReads.put({
      id: 'fit_1',
      targetId: 'tgt_1',
      items: [],
      gaps: [],
      verdict: 'apply',
      reason: '',
      createdAt: 'x'
    })
    await t.repo.resumes.put({ id: 'res_0', targetId: 'tgt_0', lines: [], createdAt: 'x' })
    await t.repo.resumes.put({ id: 'res_1', targetId: 'tgt_1', lines: [], createdAt: 'x' })
    await openRow('Globex · GPM')
    return t
  }

  it('asks first, and keeping it changes nothing', async () => {
    const { repo } = await withEverything()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Globex · GPM' }))
    expect(screen.getByText('Remove this job? Its fit read and resume go too.')).toBeTruthy()
    expect(await repo.targets.all()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Keep Globex · GPM' }))
    expect(screen.queryByText('Remove this job? Its fit read and resume go too.')).toBeNull()
    expect(await repo.targets.all()).toHaveLength(2)
  })

  it('removes the target, its posting source, its fit reads and its resumes, and nothing else', async () => {
    const { repo } = await withEverything()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Globex · GPM' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove Globex · GPM' }))
    await waitFor(async () => expect(await repo.targets.all()).toHaveLength(1))
    expect((await repo.sources.all()).map((s) => s.id)).toEqual(['src_1'])
    expect((await repo.fitReads.all()).map((s) => s.id)).toEqual(['fit_1'])
    expect((await repo.resumes.all()).map((s) => s.id)).toEqual(['res_1'])
    expect(screen.queryByText('Globex · GPM')).toBeNull()
    expect(screen.getByText('Initech · PM')).toBeTruthy()
  })

  it('shows the banner when a remove fails to save', async () => {
    const { repo, rt } = await withEverything()
    rt.store.remove = async () => {
      throw new Error('offline')
    }
    fireEvent.click(screen.getByRole('button', { name: 'Remove Globex · GPM' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove Globex · GPM' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect(await repo.targets.get('tgt_0')).not.toBeNull()
  })
})
