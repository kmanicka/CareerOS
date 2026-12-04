import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import acme from '../fixtures/ai/readPosting.acme.json'
import { localDay } from './domain/days'
import { exportBackup } from './model/backup'
import { App } from './App'
import { pending } from './model/migrate'
import { STEPS } from './model/migrations'
import { createRepo, type Repo } from './model/repo'
import { failPuts } from './test/builders'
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
  it('has a skip link, the seven pages in order, a count beside Jobs, and marks the current one', async () => {
    location.hash = '#/profile'
    await boot((r) => withData(r, { targets: 3 }))
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent?.replace(/\d+$/, ''))).toEqual([
      'Today',
      'Jobs',
      'Network',
      'Learn',
      'Coaches',
      'Profile',
      'Settings'
    ])
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '#/today',
      '#/targets',
      '#/network',
      '#/learn',
      '#/coaches',
      '#/profile',
      '#/settings'
    ])
    expect(links[1].textContent).toBe('Jobs3')
    // No count from Claude until the inbox gives one: not even a 0.
    expect(links[0].textContent).toBe('Today')
    expect(links.filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.textContent)).toEqual([
      'Profile'
    ])
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip.getAttribute('href')).toBe('#content')
    expect(document.getElementById('content')).toBeTruthy()
  })

  it('shows the brand at the top of the rail, not the person', async () => {
    await boot((r) => withData(r, { name: 'Jordan Rivera' }))
    const rail = await screen.findByRole('complementary', { name: 'Conversations and pages' })
    expect(within(rail).getByText('CareerOS')).toBeTruthy()
    expect(within(rail).queryByText('Jordan Rivera')).toBeNull()
  })

  it('opens on Jobs once there is a job (#209), and shows a visible h1 on each screen', async () => {
    await boot((r) => withData(r, { targets: 1 }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Jobs'))
    for (const [hash, h] of [
      ['#/profile', 'Profile'],
      ['#/targets', 'Jobs'],
      ['#/network', 'Network'],
      ['#/network/contact_none', 'Contact not found'],
      ['#/learn', 'Learn'],
      ['#/coaches', 'Coaches'],
      ['#/feedback', 'Settings'],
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
    await screen.findByRole('heading', { level: 1, name: 'Jobs' })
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
    expect(await screen.findByRole('heading', { level: 1, name: 'Getting started' })).toBeTruthy()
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

describe('first run and the home address', () => {
  it.each(['', '#', '#/'])('a new person at the home address "%s" lands in Getting started', async (hash) => {
    location.hash = hash
    await boot()
    expect(await screen.findByRole('heading', { level: 1, name: 'Getting started' })).toBeTruthy()
    expect(screen.getByText('Before anything else, how are things right now?')).toBeTruthy()
    expect(location.hash).toBe('#/start')
  })

  it('once Getting started is saved, the home address opens it at its own address', async () => {
    await boot()
    fireEvent.click(await screen.findByRole('button', { name: 'Laid off' }))
    await waitFor(() => expect(location.hash).toBe('#/c/conv_start'))
    const convs = await screen.findByRole('navigation', { name: 'Conversations' }, { timeout: 3000 })
    expect(
      within(convs)
        .getByRole('link', { name: /Getting started/ })
        .getAttribute('aria-current')
    ).toBe('page')
    act(() => {
      location.hash = ''
    })
    await waitFor(() => expect(location.hash).toBe('#/c/conv_start'))
  })

  it('a returning person at the home address goes to the most recent conversation', async () => {
    await boot(async (r) => {
      await withData(r)
      await r.chats.save({
        id: 'c_old',
        title: 'Old',
        titleBy: 'app',
        topic: { kind: 'topic' },
        coach: 'career',
        createdAt: T,
        updatedAt: T,
        messages: []
      })
      await r.chats.save({
        id: 'c_new',
        title: 'Newer',
        titleBy: 'app',
        topic: { kind: 'topic' },
        coach: 'career',
        createdAt: T,
        updatedAt: '2026-11-05T00:00:00.000Z',
        messages: []
      })
    })
    await waitFor(() => expect(location.hash).toBe('#/c/c_new'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Newer' })).toBeTruthy()
  })

  it('a person with data and no conversation yet gets Today at the home address', async () => {
    await boot((r) => withData(r, { name: 'Jordan Rivera' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy()
    expect(location.hash).toBe('')
  })

  it.each([
    ['#/today', 'Today'],
    ['#/profile', 'Profile'],
    ['#/settings', 'Settings'],
    ['#/gallery', 'CareerOS design system']
  ])('a new person who opens %s by hand gets that page', async (hash, h) => {
    location.hash = hash
    await boot()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(h)
    expect(location.hash).toBe(hash)
  })

  it('a person who chose "Set up later" in 1.x and has nothing gets Today, not Getting started', async () => {
    await boot(async (r) => {
      await r.meta.put('setup', { id: 'setup', dismissed: true })
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy()
    expect(location.hash).toBe('')
  })

  it('shows a page for a person with data even with no direction', async () => {
    location.hash = '#/profile'
    await boot(async (r) => {
      await r.records.put(person('Jordan Rivera'))
    })
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Profile')
  })
})

describe('welcome back (#215)', () => {
  it('after weeks away says welcome back with one way in and no overdue list, then not again', async () => {
    const { repo } = await boot(async (r) => {
      await withData(r, { targets: 1 })
      await r.setPrefs({ lastSeen: '2026-01-01' })
    })
    const banner = await screen.findByRole('region', { name: 'Welcome back.' })
    expect(banner.textContent).not.toMatch(/overdue|missed|days/i)
    await waitFor(async () => expect((await repo.prefs()).lastSeen).not.toBe('2026-01-01'))
    fireEvent.click(within(banner).getByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region', { name: 'Welcome back.' })).toBeNull()
  })
  it('says nothing after a short time away', async () => {
    await boot(async (r) => {
      await withData(r, { targets: 1 })
      await r.setPrefs({ lastSeen: new Date().toISOString().slice(0, 10) })
    })
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('region', { name: 'Welcome back.' })).toBeNull()
  })
})

describe('the backup reminder at start (#290)', () => {
  it('starts its 30 days on the first start with this version', async () => {
    const { repo } = await boot(async (r) => {
      await withData(r, { targets: 1 })
    })
    await screen.findByRole('heading', { level: 1 })
    const today = localDay(new Date())
    await waitFor(async () => expect((await repo.prefs()).backupRemindFrom).toBe(today))
    expect(screen.queryByRole('region', { name: 'Back up your data' })).toBeNull()
  })
  it("the reminder's link opens Settings with focus on Your data", async () => {
    location.hash = '#/settings?data'
    await boot(async (r) => {
      await withData(r, { targets: 1 })
    })
    const heading = await screen.findByRole('heading', { level: 2, name: 'Your data' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })
  it('keeps the day it already has', async () => {
    const { repo } = await boot(async (r) => {
      await withData(r, { targets: 1 })
      await r.setPrefs({ backupRemindFrom: '2026-01-01' })
    })
    await screen.findByRole('heading', { level: 1 })
    await waitFor(async () => expect((await repo.prefs()).lastSeen).toBeTruthy())
    expect((await repo.prefs()).backupRemindFrom).toBe('2026-01-01')
  })
})

describe('updating 1.x data at start (#281)', () => {
  const NOTICE = /^We backed up your data, then updated it for this version\./
  /** Holds every write to `collection` until `release` is called. */
  function holdPuts(rt: LocalRuntime, collection: string) {
    const put = rt.store.put
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    rt.store.put = (async (c: string, id: string, doc: unknown) => {
      if (c === collection) await gate
      return put(c, id, doc)
    }) as typeof put
    return () => {
      release()
      rt.store.put = put
    }
  }

  it('shows the progress, keeps a backup, then says so until OK, and not after a reload', async () => {
    const rt = localRuntime()
    const go = holdPuts(rt, 'backups')
    const { repo, unmount } = await boot(async (r) => {
      await withData(r, { name: 'Jordan Rivera', targets: 1 })
    }, rt)
    expect(await screen.findByText('Updating your data…')).toBeTruthy()
    expect(screen.getByText(`Updating… 0 of ${STEPS.length}`)).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
    // A screen reader hears the start once and the end once, not each step.
    expect(screen.getByTestId('announcer').textContent).toBe('Updating your data. This can take a while.')
    go()
    const notice = await screen.findByRole('region', { name: NOTICE })
    expect(notice.textContent).toContain('under Settings > Your data')
    expect(screen.getByTestId('announcer').textContent).toBe('Your data is updated.')
    const [backup] = await repo.backups.list()
    expect(backup.schema).toBe(1)
    expect(JSON.parse((await repo.backups.get(backup.id))!)).toMatchObject({ app: 'careeros', targets: [{ id: 't0' }] })
    expect(await pending(rt.store)).toEqual([])

    // A reload before OK says it again; after OK, not again.
    unmount()
    render(<App boot={() => Promise.resolve(rt)} />)
    fireEvent.click(within(await screen.findByRole('region', { name: NOTICE })).getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull()
    await waitFor(async () => expect((await repo.prefs()).updateSeen).toBe(backup.id))
    cleanup()
    render(<App boot={() => Promise.resolve(rt)} />)
    await screen.findByRole('navigation', { name: 'Main' })
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull()
    expect(await repo.backups.list()).toHaveLength(1)
  })

  it('says nothing to someone new, and marks the empty store current', async () => {
    const { rt, repo } = await boot()
    await screen.findByRole('navigation', { name: 'Main' })
    expect(screen.queryByText('Updating your data…')).toBeNull()
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull()
    expect(await repo.backups.list()).toEqual([])
    await waitFor(async () => expect(await rt.store.get('meta', 'schema')).toMatchObject({ version: 4 }))
  })

  it('does not open on data whose backup failed, changes nothing, and Try again resumes', async () => {
    const rt = localRuntime()
    const fill = (r: Repo) => withData(r, { targets: 1 })
    await fill(createRepo(rt.store))
    const restore = failPuts(rt, 'backupPages')
    render(<App boot={() => Promise.resolve(rt)} />)
    const main = await screen.findByRole('main')
    await within(main).findByText(
      "CareerOS couldn't finish updating your data. Nothing was lost. Check your connection and try again."
    )
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
    expect(await rt.store.get('meta', 'schema')).toBeNull()
    expect(await rt.store.list('backups')).toEqual([])
    expect(await createRepo(rt.store).targets.all()).toHaveLength(1)

    restore()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('region', { name: NOTICE })
    expect(await pending(rt.store)).toEqual([])
    expect(await rt.store.list('backups')).toHaveLength(1)
  })

  it('a step that fails after the backup stops the app too, and Try again finishes the rest', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await withData(repo, { targets: 1 })
    const restore = failPuts(rt, 'meta')
    render(<App boot={() => Promise.resolve(rt)} />)
    await within(await screen.findByRole('main')).findByText(/^CareerOS couldn't finish updating your data\./)
    restore()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('region', { name: NOTICE })
    expect(await pending(rt.store)).toEqual([])
  })

  it('tells someone who had chosen another country, once, that CareerOS now focuses on the US (#510)', async () => {
    const US = 'CareerOS now focuses on tech jobs in the US. Your data is kept.'
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await withData(repo, { targets: 1 })
    await rt.store.put('meta', 'prefs', { showChecks: false, searching: 'canada' })
    const old = STEPS.filter((s) => s.to <= 3).map((s) => s.id)
    await rt.store.put('meta', 'schema', { id: 'schema', version: 3, steps: old, history: [] })
    const { unmount } = render(<App boot={() => Promise.resolve(rt)} />)
    const note = await screen.findByRole('region', { name: US })
    expect(note.textContent).toContain('Advice on work permits, pay and support now follows US rules.')
    // Its own OK; the update notice beside it stays until its own.
    fireEvent.click(within(note).getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('region', { name: US })).toBeNull()
    expect(screen.getByRole('region', { name: NOTICE })).toBeTruthy()
    await waitFor(async () => expect((await repo.prefs()).usNote).toBe(false))
    unmount()
    render(<App boot={() => Promise.resolve(rt)} />)
    await screen.findByRole('region', { name: NOTICE })
    expect(screen.queryByRole('region', { name: US })).toBeNull()
    expect((await repo.prefs()).searching).toBe('us')
  })

  it('says nothing about the US to someone who searched there', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await withData(repo, { targets: 1 })
    await rt.store.put('meta', 'prefs', { showChecks: false, searching: 'us' })
    render(<App boot={() => Promise.resolve(rt)} />)
    await screen.findByRole('region', { name: NOTICE })
    expect(screen.queryByText(/now focuses on tech jobs in the US/)).toBeNull()
  })

  it('moves a backup kept by the first 2.0 start into the account backups, and removes the old copy', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await withData(repo, { targets: 1 })
    const old = await exportBackup(repo, 1)
    await repo.meta.put('upgrade', { at: '2026-10-01T00:00:00.000Z', backup: old })
    render(<App boot={() => Promise.resolve(rt)} />)
    await screen.findByRole('region', { name: NOTICE })
    const heads = await repo.backups.list()
    expect(heads.map((h) => h.at.slice(0, 10))).toEqual([new Date().toISOString().slice(0, 10), '2026-10-01'])
    expect(await repo.backups.get(heads[1].id)).toBe(old)
    expect(await repo.meta.get('upgrade')).toBeNull()
  })
})

describe('Feedback in Settings (#511)', () => {
  it('the old Feedback address opens Settings with focus on Feedback, and marks Settings in the rail', async () => {
    location.hash = '#/feedback'
    await boot(async (r) => {
      await withData(r, { targets: 1 })
    })
    const heading = await screen.findByRole('heading', { level: 2, name: 'Feedback' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Settings')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Settings' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).queryByRole('link', { name: 'Feedback' })).toBeNull()
  })
})
