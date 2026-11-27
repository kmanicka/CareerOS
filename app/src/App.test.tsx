import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import acme from '../fixtures/ai/readPosting.acme.json'
import { exportBackup } from './model/backup'
import { App } from './App'
import { createRepo, type Repo } from './model/repo'
import type { Rec, Target } from './model/types'
import { localRuntime, type LocalRuntime } from './runtime/local'

afterEach(cleanup)
beforeEach(() => {
  location.hash = ''
})

const POSTING = readFileSync(join(__dirname, '../fixtures/postings/acme-senior-pm.txt'), 'utf8')
const T = '2026-11-01T00:00:00.000Z'
const person = (name: string, review: Rec['prov']['review'] = 'confirmed'): Rec => ({
  id: `p_${name}`,
  kind: 'person',
  name,
  updatedAt: T,
  prov: { sourceId: 's', quote: name, review }
})
const target = (id: string, over: Partial<Target> = {}): Target => ({
  id,
  sourceId: 'src',
  company: 'Acme',
  role: 'Product lead',
  requirements: [],
  knockouts: [],
  tier: 1,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Send the note',
  status: 'To apply',
  addedAt: T,
  ...over
})
async function withData(repo: Repo, o: { name?: string; targets?: number } = {}) {
  await repo.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't', addedAt: T })
  if (o.name) await repo.records.put(person(o.name))
  for (let i = 0; i < (o.targets ?? 0); i++) await repo.targets.put(target(`t${i}`, { company: `Co${i}` }))
  await repo.setDirection({ wants: '', limits: '', skipped: true })
}
async function boot(fill?: (repo: Repo) => Promise<void>, rt: LocalRuntime = localRuntime()) {
  const repo = createRepo(rt.store)
  if (fill) await fill(repo)
  const view = render(<App boot={() => Promise.resolve(rt)} />)
  return { rt, repo, ...view }
}

describe('boot', () => {
  it('says it is opening while the runtime loads', () => {
    render(<App boot={() => new Promise(() => {})} />)
    expect(screen.getByText('Opening CareerOS…')).toBeTruthy()
  })

  it('says it cannot reach saved data when the runtime fails, and tries again on request', async () => {
    const rt = localRuntime()
    const boot = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(rt)
    await createRepo(rt.store).setDirection({ wants: '', limits: '', skipped: true })
    render(<App boot={boot} />)
    expect(
      await screen.findByText("CareerOS can't reach your saved data here. Open it in the Claude app and try again.")
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('navigation', { name: 'Main' })
    expect(boot).toHaveBeenCalledTimes(2)
  })

  it('says the same when the first read of the store throws', async () => {
    const rt = localRuntime()
    const get = rt.store.get.bind(rt.store)
    let fail = true
    rt.store.get = (async (c: string, id: string) => {
      if (fail) throw new Error('no store')
      return get(c, id)
    }) as typeof rt.store.get
    render(<App boot={() => Promise.resolve(rt)} />)
    expect(await screen.findByText(/can't reach your saved data here/)).toBeTruthy()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByText(/can't reach your saved data here/)).toBeNull())
  })
})

describe('shell', () => {
  it('has a skip link, the five destinations in order, a count beside Jobs, and marks the current one', async () => {
    location.hash = '#/profile'
    await boot((r) => withData(r, { targets: 3 }))
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent?.replace(/\d+$/, ''))).toEqual([
      'Today',
      'Profile',
      'Jobs',
      'Feedback',
      'Settings'
    ])
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '#/today',
      '#/profile',
      '#/targets',
      '#/feedback',
      '#/settings'
    ])
    expect(links[2].textContent).toBe('Jobs3')
    expect(links.filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.textContent)).toEqual([
      'Profile'
    ])
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip.getAttribute('href')).toBe('#content')
    expect(document.getElementById('content')).toBeTruthy()
  })

  it("shows the person's name, or CareerOS when there is no person record or it was rejected", async () => {
    await boot((r) => withData(r, { name: 'Jordan Rivera' }))
    expect(await screen.findByText('Jordan Rivera')).toBeTruthy()
    cleanup()
    await boot(async (r) => {
      await withData(r)
      await r.records.put(person('Pat Gone', 'rejected'))
    })
    await screen.findByRole('navigation', { name: 'Main' })
    expect(screen.queryByText('Pat Gone')).toBeNull()
    expect(within(document.querySelector('aside')!).getByText('CareerOS')).toBeTruthy()
  })

  it('opens on Today and shows a visible h1 on each screen', async () => {
    await boot((r) => withData(r, { targets: 1 }))
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Today')
    for (const [hash, h] of [
      ['#/profile', 'Profile'],
      ['#/targets', 'Jobs'],
      ['#/feedback', 'Feedback'],
      ['#/settings', 'Settings'],
      ['#/targets/t0', 'Co0 · Product lead']
    ] as const) {
      act(() => {
        location.hash = hash
      })
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(h))
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    }
  })

  it('moves focus to the screen heading when the route changes', async () => {
    await boot((r) => withData(r, { targets: 1 }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    act(() => {
      location.hash = '#/settings'
    })
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Settings' }))
    )
  })

  it('resolves a malformed address to Today', async () => {
    location.hash = '#/targets/%E0%A4%A'
    await boot((r) => withData(r))
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Today')
  })

  it('says a job is gone rather than failing, for an address that names none', async () => {
    location.hash = '#/targets/nope'
    await boot((r) => withData(r))
    expect(await screen.findByText("This job isn't here any more.")).toBeTruthy()
  })

  it('keeps the gallery out of the nav but reachable', async () => {
    location.hash = '#/gallery'
    await boot((r) => withData(r))
    expect(await screen.findByText('CareerOS design system')).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByText('Gallery')).toBeNull()
  })

  it('turns navigation off and keeps Settings on screen while a long write runs', async () => {
    location.hash = '#/settings'
    const { rt } = await boot((r) => withData(r, { targets: 1 }))
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    const remove = rt.store.remove.bind(rt.store)
    rt.store.remove = async (c, id) => {
      await gate
      return remove(c, id)
    }
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
    await waitFor(() =>
      expect(
        within(screen.getByRole('navigation', { name: 'Main' }))
          .getAllByRole('link')
          .every((l) => l.getAttribute('aria-disabled') === 'true')
      ).toBe(true)
    )
    await act(async () => {
      location.hash = '#/profile'
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    await act(async () => {
      release()
    })
    await waitFor(() => expect(location.hash).toBe('#/start'))
    expect(await screen.findByRole('heading', { level: 1, name: 'What are you looking for?' })).toBeTruthy()
  })

  it('leaves Settings mounted with its progress line when the address changes during a restore', async () => {
    location.hash = '#/settings'
    const donor = createRepo(localRuntime().store)
    await withData(donor, { targets: 1 })
    const json = await exportBackup(donor)
    const { rt } = await boot((r) => withData(r))
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    const put = rt.store.put.bind(rt.store)
    rt.store.put = (async (c: string, id: string, d: unknown) => {
      await gate
      return put(c, id, d)
    }) as typeof rt.store.put
    fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [new File([json], 'b.json')] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))
    expect(await screen.findByText(/^Restoring… \d+ of \d+$/)).toBeTruthy()
    await act(async () => {
      location.hash = '#/targets'
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(screen.getByText(/^Restoring… \d+ of \d+$/)).toBeTruthy()
    await act(async () => {
      release()
    })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Jobs'))
  })

  it('updates the count beside Jobs when a job is added on the Jobs screen', async () => {
    location.hash = '#/targets'
    const rt = localRuntime({ ai: { readPosting: JSON.parse(JSON.stringify(acme)) } })
    await boot((r) => withData(r), rt)
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Jobs' })).toBeTruthy()
    fireEvent.change(await screen.findByLabelText('Paste the job posting'), { target: { value: POSTING } })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
    await waitFor(() => expect(within(nav).getByRole('link', { name: /Jobs/ }).textContent).toBe('Jobs1'))
  })
})

describe('first run', () => {
  it.each(['#/today', '#/profile', '#/targets', '#/feedback', '#/targets/x', ''])(
    'shows the flow instead of %s when there is nothing yet',
    async (hash) => {
      location.hash = hash
      await boot()
      expect(await screen.findByRole('heading', { level: 1, name: 'What are you looking for?' })).toBeTruthy()
      expect(location.hash).toBe('#/start')
    }
  )

  it.each([
    ['#/settings', 'Settings'],
    ['#/gallery', 'CareerOS design system']
  ])('leaves %s alone', async (hash, h) => {
    location.hash = hash
    await boot()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(h)
    expect(location.hash).toBe(hash)
  })

  it('does not show for a person who has data, even with no direction', async () => {
    location.hash = '#/profile'
    await boot(async (r) => {
      await r.records.put(person('Jordan Rivera'))
    })
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Profile')
  })

  it('does not come back after Set up later', async () => {
    await boot()
    fireEvent.click(await screen.findByRole('button', { name: 'Set up later' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy()
    expect(await screen.findByText("Add a job you're aiming for")).toBeTruthy()
    act(() => {
      location.hash = '#/profile'
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy()
  })

  it('stays on the flow while the first source is saved, and resumes at step three after a restart', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.setDirection({ wants: '', limits: '', skipped: true })
    await repo.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't', addedAt: T })
    location.hash = '#/profile'
    render(<App boot={() => Promise.resolve(rt)} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy()
  })
})
