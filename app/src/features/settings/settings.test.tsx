import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportBackup } from '../../model/backup'
import { createRepo, type Repo } from '../../model/repo'
import { localRuntime, type LocalRuntime } from '../../runtime/local'
import type { Runtime } from '../../runtime/types'
import { SettingsScreen } from './index'

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/settings'
})
const T = '2026-11-01T00:00:00.000Z'
const PRIVACY =
  "Your data is kept in your own Claude account. What you add is sent to Claude to be read, under Claude's own privacy terms."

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
  render(<SettingsScreen repo={repo} rt={patched} today={() => new Date('2026-11-26T12:00:00Z')} {...extra} />)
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
    for (const h of ['Your data', 'Delete everything', 'App', 'Privacy'])
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeTruthy()
    expect(screen.getByText(PRIVACY)).toBeTruthy()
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
      expect(await screen.findByRole('status')).toHaveProperty(
        'textContent',
        expect.stringMatching(/^Restoring… \d+ of \d+$/)
      )
      expect(busy).toEqual([true])
      await act(async () => {
        release()
      })
      await waitFor(() => expect(busy).toEqual([true, false]))
      expect((await repo.sources.all()).map((s) => s.id)).toEqual(['s1'])
      expect((await repo.targets.all()).map((t) => t.id)).toEqual(['t1'])
      expect(await screen.findByText('Restored.')).toBeTruthy()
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

    it('when a write fails partway, says what is here is incomplete, stays, keeps the file, and a second Restore ends with exactly the backup', async () => {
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
        seen ||= screen.queryByRole('status')?.textContent ?? ''
        return remove(c, id)
      }
      fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
      fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
      await waitFor(() => expect(location.hash).toBe('#/start'))
      expect(seen).toMatch(/^Deleting… \d+ of \d+$/)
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
})
