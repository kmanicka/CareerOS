import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportBackup } from '../../model/backup'
import { baseOf, createRepo, type Repo } from '../../model/repo'
import { localRuntime, type LocalRuntime } from '../../runtime/local'
import type { Runtime } from '../../runtime/types'
import { Announcer } from '../../ui'
import { SettingsScreen } from './index'

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/settings'
})
const T = '2026-11-01T00:00:00.000Z'
/** What every delete toast says is kept (#311). */
const KEPT_LINE =
  'Your facts, jobs, fit reads, resumes, plans, drafts, contacts, credentials, other spellings and career breaks are kept.'
const PRIVACY =
  "Your data is kept in your own Claude account. When you ask CareerOS to read or write something, the text that task needs is sent to Claude, under Claude's own privacy terms."

async function fill(repo: Repo) {
  await repo.sources.put({ id: 's1', kind: 'resume', name: 'Resume', text: 'Jordan Rivera SQL', addedAt: T })
  await repo.records.put({
    id: 'k1',
    kind: 'skill',
    name: 'SQL',
    updatedAt: T,
    prov: { sourceId: 's1', quote: 'SQL', review: 'confirmed' }
  })
  await repo.setDirection({ wants: 'a', limits: 'b', skipped: false })
}
function open(over: Partial<Runtime> = {}, extra: { onBusy?: (b: boolean) => void } = {}) {
  const rt: LocalRuntime = localRuntime()
  const patched = Object.assign(rt, over) as LocalRuntime
  const repo = createRepo(patched.store)
  render(
    <>
      <SettingsScreen repo={repo} rt={patched} today={() => new Date('2026-11-26T12:00:00Z')} {...extra} />
      <Announcer />
    </>
  )
  return { rt: patched, repo }
}
async function backupJson(): Promise<string> {
  const donor = createRepo(localRuntime().store)
  await fill(donor)
  await donor.targets.put({
    id: 't1',
    sourceId: 's1',
    company: 'Initech',
    role: 'Lead',
    requirements: [],
    knockouts: [],
    tier: 1,
    tierSetBy: 'app',
    reason: '',
    nextStep: 'n',
    status: 'To apply',
    addedAt: T
  })
  return exportBackup(donor)
}
const file = (text: string) => new File([text], 'b.json', { type: 'application/json' })
const pick = (f: File) => fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [f] } })

describe('Settings', () => {
  it('has the sections, a heading and the exact privacy note', () => {
    open()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    for (const h of [
      'Appearance',
      'Conversations',
      'Support',
      'Your data',
      'Delete everything',
      'About the coaches',
      'App',
      'Feedback',
      'Diagnostics',
      'Privacy'
    ])
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeTruthy()
    expect(screen.getByText(PRIVACY)).toBeTruthy()
  })

  it('has Feedback as its own section, between App and Diagnostics (#511)', () => {
    open()
    const h2s = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(h2s.slice(h2s.indexOf('App'), h2s.indexOf('App') + 3)).toEqual(['App', 'Feedback', 'Diagnostics'])
    const feedback = screen.getByRole('region', { name: 'Feedback' })
    expect(within(feedback).getByRole('group', { name: 'What kind of note is this?' })).toBeTruthy()
    expect(within(feedback).getByRole('button', { name: 'Open GitHub to send' })).toBeTruthy()
  })

  it('exports a dated backup file through the runtime', async () => {
    const { rt, repo } = open()
    await fill(repo)
    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
    await waitFor(() => expect(rt.saved).toHaveLength(1))
    expect(rt.saved[0].filename).toBe('careeros-backup-2026-11-26.json')
    expect(JSON.parse(rt.saved[0].data as string)).toMatchObject({ app: 'careeros', sources: [{ id: 's1' }] })
    expect(await screen.findByText('Saved careeros-backup-2026-11-26.json')).toBeTruthy()
  })

  it('says so when the file did not save', async () => {
    const { rt } = open()
    rt.files.save = async () => false
    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
    expect(await screen.findByText("The backup didn't save. Try again.")).toBeTruthy()
  })

  describe('the day of the last backup (#290)', () => {
    it('is kept when the file saves', async () => {
      const { repo } = open()
      fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
      await screen.findByText('Saved careeros-backup-2026-11-26.json')
      expect((await repo.prefs()).lastBackupAt).toBe('2026-11-26')
    })

    it.each([
      ['declined', async () => false],
      [
        'failed',
        async () => {
          throw new Error('disk')
        }
      ]
    ])('stays as it was when the save is %s', async (_, save) => {
      const { rt, repo } = open()
      await repo.setPrefs({ lastBackupAt: '2026-09-01' })
      rt.files.save = save
      fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
      await screen.findByRole('button', { name: 'Export backup' })
      await waitFor(() => expect(screen.queryByText(/didn't save/)).toBeTruthy())
      expect((await repo.prefs()).lastBackupAt).toBe('2026-09-01')
    })
  })

  it("opened from Today's reminder, puts focus on Your data", async () => {
    const rt = localRuntime()
    render(<SettingsScreen repo={createRepo(rt.store)} rt={rt} toYourData />)
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Your data' }))
    )
  })

  it('opened at the old Feedback address, puts focus on Feedback', async () => {
    const rt = localRuntime()
    render(<SettingsScreen repo={createRepo(rt.store)} rt={rt} toFeedback />)
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Feedback' }))
    )
  })

  it('opened from the set-replies note, puts focus on Diagnostics (#517)', async () => {
    const rt = localRuntime()
    render(<SettingsScreen repo={createRepo(rt.store)} rt={rt} toDiagnostics />)
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Diagnostics' }))
    )
  })

  describe('the backup from before the update (#281)', () => {
    it('downloads the latest one kept in the account, named for its day', async () => {
      const rt = localRuntime()
      const repo = createRepo(rt.store)
      await fill(repo)
      await repo.backups.save(await exportBackup(repo, 1), '2026-10-01T09:00:00.000Z')
      const latest = await exportBackup(repo, 1)
      await repo.backups.save(latest, '2026-11-20T09:00:00.000Z')
      render(<SettingsScreen repo={repo} rt={rt} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Download the backup from before the update' }))
      await waitFor(() => expect(rt.saved).toHaveLength(1))
      expect(rt.saved[0]).toEqual({ filename: 'careeros-backup-before-update-2026-11-20.json', data: latest })
      expect(await screen.findByText('Saved careeros-backup-before-update-2026-11-20.json')).toBeTruthy()
    })

    it('is not offered when no update kept a backup', async () => {
      const { repo } = open()
      await fill(repo)
      await screen.findByRole('button', { name: 'Export backup' })
      await act(async () => {})
      expect(screen.queryByRole('button', { name: 'Download the backup from before the update' })).toBeNull()
    })
  })

  describe('restore', () => {
    it('asks first, and cancel changes nothing', async () => {
      const { repo } = open()
      await fill(repo)
      pick(file(await backupJson()))
      expect(await screen.findByText('Restoring replaces everything here with the backup.')).toBeTruthy()
      expect(screen.getByText('Keep this window open until it finishes.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByText('Restoring replaces everything here with the backup.')).toBeNull()
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
    })

    it('replaces everything with the backup, with a progress line and navigation off until done', async () => {
      const donor = createRepo(localRuntime().store)
      await fill(donor)
      await donor.targets.put({
        id: 't1',
        sourceId: 's1',
        company: 'Initech',
        role: 'Lead',
        requirements: [],
        knockouts: [],
        tier: 1,
        tierSetBy: 'app',
        reason: '',
        nextStep: 'n',
        status: 'To apply',
        addedAt: T
      })
      const json = await exportBackup(donor)
      const busy: boolean[] = []
      const { repo } = open({}, { onBusy: (b) => busy.push(b) })
      await repo.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
      const slow = repo.records.put.bind(repo.records)
      let release!: () => void
      const gate = new Promise<void>((r) => {
        release = r
      })
      repo.records.put = async (r) => {
        await gate
        return slow(r)
      }
      pick(file(json))
      fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))
      expect(await screen.findByText(/^Restoring… \d+ of \d+$/)).toBeTruthy()
      // The count is only shown. A screen reader hears that it started, once, and how it ended, once.
      expect(screen.getByTestId('announcer').textContent).toBe('Restoring your backup. This can take a while.')
      expect(screen.getByText(/^Restoring… \d+ of \d+$/).closest('[aria-live], [role="status"]')).toBeNull()
      expect(busy).toEqual([true])
      await act(async () => {
        release()
      })
      await waitFor(() => expect(busy).toEqual([true, false]))
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
      expect((await repo.targets.all()).map((t) => t.id)).toEqual(['t1'])
      // The first note is the page's message; Feedback's warning is a note too.
      await waitFor(() => expect(screen.getAllByRole('note')[0].textContent).toBe('Restored.'))
      expect(screen.getByTestId('announcer').textContent).toBe('Restored.')
    })

    it.each([
      ['{"app":"other"}', "That file isn't a CareerOS backup."],
      ['{"app":"careeros","schema":99}', 'That backup is from a newer version of CareerOS. Update the app first.'],
      ['not json', "That file couldn't be read."]
    ])('says at once why %s was refused, with no confirm, and keeps the data', async (text, message) => {
      const { repo } = open()
      await fill(repo)
      pick(file(text))
      expect(await screen.findByText(message)).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
      expect(screen.queryByText('Restoring replaces everything here with the backup.')).toBeNull()
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
    })

    it('when a write fails partway, puts back what was here, says nothing changed, stays, and keeps the file', async () => {
      const json = await backupJson()
      const { rt, repo } = open()
      await repo.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
      const put = rt.store.put.bind(rt.store)
      let n = 0
      let broken = true
      rt.store.put = (async (c: string, id: string, doc: unknown) => {
        if (broken && ++n === 3) throw new Error('x')
        return put(c, id, doc)
      }) as typeof rt.store.put
      pick(file(json))
      fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))
      expect(
        await screen.findByText(
          "The restore didn't finish, so nothing here changed. Check your connection and restore again."
        )
      ).toBeTruthy()
      expect(location.hash).toBe('#/settings')
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['old'])
      broken = false
      fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
      expect(await screen.findByText('Restored.')).toBeTruthy()
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
      expect((await repo.records.all()).map((s) => s.id)).toEqual(['k1'])
      expect((await repo.targets.all()).map((s) => s.id)).toEqual(['t1'])
    })

    it('when putting back fails too, says what is here is incomplete, and a second Restore ends with exactly the backup', async () => {
      const json = await backupJson()
      const { rt, repo } = open()
      await repo.sources.put({ id: 'old', kind: 'typed', name: 'o', text: 't', addedAt: T })
      const put = rt.store.put.bind(rt.store)
      let broken = true
      rt.store.put = (async (c: string, id: string, doc: unknown) => {
        if (broken && baseOf(c) === 'sources') throw new Error('x')
        return put(c, id, doc)
      }) as typeof rt.store.put
      pick(file(json))
      fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))
      expect(
        await screen.findByText(
          "The restore stopped partway, so what's here is incomplete. Choose the same backup file and restore again."
        )
      ).toBeTruthy()
      expect(location.hash).toBe('#/settings')
      broken = false
      fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
      expect(await screen.findByText('Restored.')).toBeTruthy()
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
      expect((await repo.records.all()).map((s) => s.id)).toEqual(['k1'])
      expect((await repo.targets.all()).map((s) => s.id)).toEqual(['t1'])
    })
  })

  describe('delete everything', () => {
    it('stays off until DELETE is typed, then wipes with progress and goes to the first-run flow', async () => {
      const busy: boolean[] = []
      const { repo } = open({}, { onBusy: (b) => busy.push(b) })
      await fill(repo)
      const button = screen.getByRole('button', { name: 'Delete everything' })
      expect((button as HTMLButtonElement).disabled).toBe(true)
      expect(
        screen.getByText(/Backups and resumes you downloaded are files on your device, which it does not touch/)
      ).toBeTruthy()
      const box = screen.getByLabelText('Type DELETE to confirm')
      fireEvent.change(box, { target: { value: 'delete' } })
      expect((button as HTMLButtonElement).disabled).toBe(true)
      fireEvent.change(box, { target: { value: 'DELETE' } })
      expect((button as HTMLButtonElement).disabled).toBe(false)
      fireEvent.click(button)
      await waitFor(() => expect(location.hash).toBe('#/start'))
      expect(await repo.sources.all()).toEqual([])
      expect(await repo.direction()).toBeNull()
      expect(busy).toEqual([true, false])
    })

    it('when a removal fails, stays on Settings with the error, keeps DELETE typed, and a second press finishes', async () => {
      const { rt, repo } = open()
      await fill(repo)
      const remove = rt.store.remove.bind(rt.store)
      let n = 0
      let broken = true
      rt.store.remove = async (c, id) => {
        if (broken && ++n === 2) throw new Error('x')
        return remove(c, id)
      }
      fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
      fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
      expect(
        await screen.findByText('Not everything was deleted. Check your connection and press Delete everything again.')
      ).toBeTruthy()
      expect(location.hash).toBe('#/settings')
      expect((await repo.sources.all()).length + (await repo.records.all()).length).toBeGreaterThan(0)
      expect((screen.getByLabelText('Type DELETE to confirm') as HTMLInputElement).value).toBe('DELETE')
      broken = false
      fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
      await waitFor(() => expect(location.hash).toBe('#/start'))
      expect(await repo.sources.all()).toEqual([])
      expect(await repo.records.all()).toEqual([])
    })

    it('shows a progress line while deleting', async () => {
      const { rt, repo } = open()
      await fill(repo)
      const remove = rt.store.remove.bind(rt.store)
      let seen = ''
      rt.store.remove = async (c, id) => {
        await new Promise((r) => setTimeout(r, 15))
        seen ||= screen.queryByText(/^Deleting…/)?.textContent ?? ''
        return remove(c, id)
      }
      fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
      fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
      await waitFor(() => expect(location.hash).toBe('#/start'))
      expect(seen).toMatch(/^Deleting… \d+ of \d+$/)
      expect(screen.getByTestId('announcer').textContent).toBe('Everything is deleted.')
    })
  })

  describe('app', () => {
    it('offers install only when it is available', async () => {
      const request = vi.fn(async () => {})
      open({ install: { state: async () => 'available', request } })
      fireEvent.click(await screen.findByRole('button', { name: 'Install as an app' }))
      expect(request).toHaveBeenCalled()
    })
    it.each(['unavailable', 'installed'] as const)('hides the install button when %s', async (state) => {
      open({ install: { state: async () => state, request: async () => {} } })
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Install as an app' })).toBeNull())
      if (state === 'installed') expect(await screen.findByText('CareerOS is installed as an app.')).toBeTruthy()
    })
    it('says where installing works when it is unavailable here', async () => {
      open({ install: { state: async () => 'unavailable', request: async () => {} } })
      expect(await screen.findByText('Installing as an app works in the Claude desktop app.')).toBeTruthy()
    })
    it('reads the state again after a request, also when the request is refused', async () => {
      let state: 'available' | 'installed' = 'available'
      const request = vi.fn(async () => {
        state = 'installed'
        throw new Error('refused')
      })
      open({ install: { state: async () => state, request } })
      fireEvent.click(await screen.findByRole('button', { name: 'Install as an app' }))
      expect(await screen.findByText('CareerOS is installed as an app.')).toBeTruthy()
    })
    it('shows the version', () => {
      open()
      expect(screen.getByText(`Version ${__APP_VERSION__}`)).toBeTruthy()
    })
    it('explains links and LinkedIn in the artifact when the browser is not available', async () => {
      open({ kind: 'artifact' })
      expect(
        await screen.findByText(
          'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
        )
      ).toBeTruthy()
    })
    it('does not say it in the local view', async () => {
      open()
      await screen.findByText('Privacy')
      expect(screen.queryByText(/works when CareerOS is open in a chat in the Claude desktop app/)).toBeNull()
    })
  })

  describe('2.0 sections', () => {
    async function openWith(seed: (repo: Repo) => Promise<void>) {
      const rt = localRuntime()
      const repo = createRepo(rt.store)
      await seed(repo)
      render(
        <>
          <SettingsScreen repo={repo} rt={rt} />
          <Announcer />
        </>
      )
      return { rt, repo }
    }
    const conversations = async (repo: Repo) => {
      await fill(repo)
      for (const id of ['c1', 'c2']) {
        await repo.plans.put({
          id: `plan_${id}`,
          kind: 'first-week',
          targetIds: [],
          done: [],
          madeIn: { id, title: `Topic ${id}` },
          createdAt: T,
          updatedAt: T
        })
        await repo.chats.save({
          id,
          title: `Topic ${id}`,
          titleBy: 'app',
          topic: { kind: 'topic' },
          coach: 'career',
          createdAt: T,
          updatedAt: T,
          messages: [
            {
              id: 'm1',
              at: T,
              from: 'coach',
              coach: 'career',
              blocks: [{ kind: 'card', card: { type: 'first-week', planId: `plan_${id}` } }]
            }
          ]
        })
      }
    }

    it('keeps how a message is sent and when a reply is heard, and shows the keyboard map (#215)', async () => {
      const { repo } = open()
      const typing = await screen.findByRole('region', { name: 'Typing and listening' })
      fireEvent.click(await within(typing).findByRole('button', { name: 'Ctrl+Enter' }))
      await waitFor(async () => expect((await repo.prefs()).sendKey).toBe('ctrl-enter'))
      fireEvent.click(within(typing).getByRole('button', { name: 'As it arrives' }))
      await waitFor(async () => expect((await repo.prefs()).hear).toBe('as-it-arrives'))
      fireEvent.click(within(typing).getByRole('button', { name: 'Show keyboard shortcuts' }))
      expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy()
    })

    it('shows the US support lines, always, and asks nowhere where the person is searching (#505)', () => {
      open()
      const support = screen.getByRole('region', { name: 'Support' })
      expect(support.textContent).toContain('You can talk to someone now')
      expect(Array.from(support.querySelectorAll('li')).map((l) => l.textContent)).toEqual([
        'In danger right now? Call 911.',
        'In the US, call or text 988, the Suicide and Crisis Lifeline, at any hour.'
      ])
      expect(support.textContent).toContain('only in English')
      expect(screen.queryByRole('region', { name: 'Where you’re searching' })).toBeNull()
      expect(screen.queryByLabelText('Country')).toBeNull()
    })

    it('says who writes the coaches’ words, as the chat’s info panel and PRIVACY.md do (#429)', () => {
      open()
      expect(screen.getByRole('region', { name: 'About the coaches' }).textContent).toContain(
        "The coaches aren't people. Their replies are written by Claude where it is available, and set by CareerOS from your facts where it isn't. Code checks what Claude writes about you against your facts before you see it."
      )
    })

    it('lists what a delete keeps, and says Delete everything removes all of it (#311)', async () => {
      await openWith(conversations)
      expect(await screen.findByRole('heading', { level: 3, name: 'What a delete keeps' })).toBeTruthy()
      expect(
        screen.getByText(
          'Deleting a message, a conversation or all your conversations removes only the messages. These stay:'
        )
      ).toBeTruthy()
      const kept = within(screen.getByRole('list', { name: 'What a delete keeps' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent)
      expect(kept).toEqual([
        'Facts',
        'Jobs',
        'Fit reads',
        'Resumes',
        'Plans',
        'Drafts',
        'Contacts',
        'Credentials',
        'Other spellings',
        'Career breaks'
      ])
      expect(
        screen.getByText('Delete everything, further down, removes all of them, your conversations too.')
      ).toBeTruthy()
    })

    it('Delete all conversations asks first in the page, and Cancel changes nothing', async () => {
      const confirm = vi.spyOn(window, 'confirm')
      const { repo } = await openWith(conversations)
      expect(await screen.findByText('You have 2 conversations.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Delete all conversations' }))
      const ask = screen.getByRole('group', { name: 'Delete all conversations' })
      expect(ask.textContent).toContain(`This deletes all 2 conversations and can't be undone. ${KEPT_LINE}`)
      await waitFor(() => expect(document.activeElement?.textContent).toBe('Cancel'))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('group', { name: 'Delete all conversations' })).toBeNull()
      expect(await repo.chats.list()).toHaveLength(2)
      expect(confirm).not.toHaveBeenCalled()
      confirm.mockRestore()
    })

    it('Delete all conversations deletes only them, keeps facts, jobs and plans, and says so', async () => {
      const { repo } = await openWith(async (r) => {
        await conversations(r)
        await r.targets.put({
          id: 't1',
          sourceId: 's1',
          company: 'Initech',
          role: 'Lead',
          requirements: [],
          knockouts: [],
          tier: 1,
          tierSetBy: 'app',
          reason: '',
          nextStep: 'n',
          status: 'To apply',
          addedAt: T
        })
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Delete all conversations' }))
      fireEvent.click(screen.getByRole('button', { name: 'Delete 2 conversations' }))
      const said = `Deleted 2 conversations. ${KEPT_LINE}`
      await waitFor(() => expect(screen.getAllByRole('note')[0].textContent).toBe(said))
      expect(screen.getByTestId('announcer').textContent).toBe(said)
      expect(await screen.findByText('You have no conversations.')).toBeTruthy()
      expect(await repo.chats.list()).toEqual([])
      expect((await repo.records.all()).map((r) => r.id)).toEqual(['k1'])
      expect((await repo.targets.all()).map((t) => t.id)).toEqual(['t1'])
      expect((await repo.sources.all()).map((x) => x.id)).toEqual(['s1'])
      expect((await repo.plans.all()).map((p) => p.id)).toEqual(['plan_c1', 'plan_c2'])
      expect(await repo.keptPlans.all()).toEqual([])
      expect((screen.getByRole('button', { name: 'Delete all conversations' }) as HTMLButtonElement).disabled).toBe(
        true
      )
      await waitFor(() => expect(document.activeElement?.textContent).toBe('Conversations'))
    })

    it('says when not every conversation was deleted', async () => {
      const { rt } = await openWith(conversations)
      fireEvent.click(await screen.findByRole('button', { name: 'Delete all conversations' }))
      rt.store.remove = async () => {
        throw new Error('offline')
      }
      fireEvent.click(screen.getByRole('button', { name: 'Delete 2 conversations' }))
      expect(
        await screen.findByText(
          'Not every conversation was deleted. Check your connection and press Delete all conversations again.'
        )
      ).toBeTruthy()
    })

    it('a theme that does not save goes back and says so', async () => {
      const { rt } = await openWith(async () => {})
      const theme = await screen.findByRole('group', { name: 'Theme' })
      rt.store.put = async () => {
        throw new Error('offline')
      }
      fireEvent.click(within(theme).getByRole('button', { name: 'Light' }))
      expect(await screen.findByText("That didn't save. Check your connection and try again.")).toBeTruthy()
      expect(within(theme).getByRole('button', { name: 'System' }).getAttribute('aria-pressed')).toBe('true')
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    })
  })
})

describe('Coach replies (#334)', () => {
  it('names the mode: set replies where Claude-written replies can’t run', async () => {
    open()
    expect(await screen.findByText('Coach replies')).toBeTruthy()
    expect(screen.getByText('Set replies: Claude-written replies aren’t available here')).toBeTruthy()
  })
})
