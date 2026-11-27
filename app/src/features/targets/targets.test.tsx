import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { openRow, seed, setup, addLink, target, ACME_URL } from '../../test/screens/targets'
import { normalizeUrl, sortTargets } from './targetLogic'

afterEach(cleanup)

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
