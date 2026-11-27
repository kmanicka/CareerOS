import type React from 'react'
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiError } from '../ai/errors'
import { createRepo, type Repo } from '../model/repo'
import type { Runtime } from '../runtime/types'
import { localRuntime } from '../runtime/local'
import { getRuntime } from '../runtime'
import { markListFull, resetListFull } from '../runtime/limits'
import { App } from '../App'
import { useShellData } from '../shellData'
import { TARGET } from '../test/fixtures/fitFixtures'
import { TargetScreen } from './fit'
import { FirstRun } from './firstrun'
import { PROFILE_URL, linkedInRuntime } from '../test/fixtures/linkedinFixtures'
import { LINKEDIN_MAY_BE_PARTIAL, ProfileScreen } from './profile'
import { NO_PDF_LINE, NO_PDF_NAME } from './resume/DownloadDrawer'
import { TargetsScreen } from './targets'
import { TodayScreen } from './today'
import { LOAD_FAILED, TOO_MANY_ITEMS } from './messages'

afterEach(() => {
  cleanup()
  location.hash = ''
  resetListFull()
})

/** A store whose reads fail until `heal()` is called. */
function flaky(rt: Runtime = localRuntime()) {
  let broken = true
  const list = rt.store.list.bind(rt.store)
  const get = rt.store.get.bind(rt.store)
  rt.store.list = async <T,>(c: string) => {
    if (broken) throw new Error('offline')
    return list<T>(c)
  }
  rt.store.get = async <T,>(c: string, id: string) => {
    if (broken) throw new Error('offline')
    return get<T>(c, id)
  }
  return {
    rt,
    repo: createRepo(rt.store),
    heal: () => {
      broken = false
    }
  }
}

describe('a screen whose first read fails says so and offers to try again (review B, finding 8)', () => {
  const screens: [string, (repo: Repo, rt: Runtime) => React.ReactElement][] = [
    ['Profile', (repo, rt) => <ProfileScreen repo={repo} rt={rt} />],
    ['Jobs', (repo, rt) => <TargetsScreen repo={repo} rt={rt} />],
    ['a job', (repo, rt) => <TargetScreen repo={repo} rt={rt} targetId={TARGET.id} />],
    ['Today', (repo) => <TodayScreen repo={repo} />],
    ['first run', (repo, rt) => <FirstRun repo={repo} rt={rt} />]
  ]
  it.each(screens)('%s', async (_name, el) => {
    const { rt, repo, heal } = flaky()
    render(el(repo, rt))
    expect(await screen.findByText(LOAD_FAILED)).toBeTruthy()
    heal()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByText(LOAD_FAILED)).toBeNull())
  })
})

describe('reading a file', () => {
  it('does not leave every button off when the reader throws', async () => {
    vi.doMock('../ingest/extractText', () => ({
      extractText: async () => {
        throw new Error('boom')
      }
    }))
    vi.resetModules()
    const { ProfileScreen: Fresh } = await import('./profile')
    const rt = localRuntime()
    render(<Fresh repo={createRepo(rt.store)} rt={rt} />)
    const input = await screen.findByLabelText('Resume file')
    fireEvent.change(input, { target: { files: [new File(['x'], 'r.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByText(/We couldn't read text from this file/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Add a resume file' }) as HTMLButtonElement).disabled).toBe(false)
    vi.doUnmock('../ingest/extractText')
    vi.resetModules()
  })
})

describe('the release build never falls back to memory-only storage (review B, finding 7)', () => {
  it('rejects without window.claude, so the app shows its "can\'t reach your saved data" screen', async () => {
    await expect(getRuntime(true)).rejects.toThrow()
    render(<App boot={() => getRuntime(true)} />)
    expect(await screen.findByText(/CareerOS can't reach your saved data here/)).toBeTruthy()
  })
})

describe('a list that comes back full shows the shared banner', () => {
  it('shows it in the app', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't', addedAt: 'x' })
    location.hash = '#/settings'
    render(<App boot={() => Promise.resolve(rt)} />)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(TOO_MANY_ITEMS)).toBeNull()
    markListFull('records')
    expect(await screen.findByText(TOO_MANY_ITEMS)).toBeTruthy()
  })
})

describe('the sidebar reads only what it needs once past first run (review B, finding 17)', () => {
  it('stops listing sources once it knows there is data, and reads everything again when nothing is left', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    await repo.sources.put({ id: 's', kind: 'resume', name: 'r', text: 't'.repeat(1000), addedAt: 'x' })
    await repo.records.put({
      id: 'p',
      kind: 'person',
      name: 'Jordan Rivera',
      updatedAt: 'x',
      prov: { sourceId: 's', quote: 'Jordan Rivera', review: 'confirmed' }
    })
    await repo.setDirection({ wants: '', limits: '', skipped: true })
    const list = vi.spyOn(rt.store, 'list')
    const listeners = new Set<() => void>()
    const onWrite = (fn: () => void) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    }
    const { result } = renderHook(() => useShellData(repo, '#/today', onWrite))
    await waitFor(() => expect(result.current.first).toBe(false))
    expect(result.current.name).toBe('Jordan Rivera')
    list.mockClear()
    await repo.targets.put({ ...TARGET, id: 't1' })
    listeners.forEach((fn) => fn())
    await waitFor(() => expect(result.current.targets).toBe(1))
    expect(list.mock.calls.map(([c]) => c)).not.toContain('sources')
    await repo.wipe()
    list.mockClear()
    listeners.forEach((fn) => fn())
    await waitFor(() => expect(result.current.first).toBe(true))
    expect(list.mock.calls.map(([c]) => c)).toContain('sources')
  })
})

describe('a Claude call the person cancelled shows no notice (review A, finding 8)', () => {
  it('says nothing on the Jobs screen', async () => {
    const rt = localRuntime({ ai: { readPosting: new AiError('cancelled') } })
    render(<TargetsScreen repo={createRepo(rt.store)} rt={rt} />)
    fireEvent.change(await screen.findByLabelText('Paste the job posting'), {
      target: { value: 'A posting. '.repeat(40) }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
    await screen.findByLabelText('Company')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('LinkedIn import summary (review A, finding 7)', () => {
  it('says LinkedIn may not show everything at once', async () => {
    const rt = linkedInRuntime()
    render(<ProfileScreen repo={createRepo(rt.store)} rt={rt} pause={async () => {}} />)
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: PROFILE_URL } })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    expect(await screen.findByText(new RegExp(LINKEDIN_MAY_BE_PARTIAL.replace(/\./g, '\\.')))).toBeTruthy()
  })
})

describe('a link read in a window without the browser says where it works', () => {
  it('maps browser-unavailable from a read to the needs-the-app message', async () => {
    const rt = localRuntime()
    rt.browser.available = async () => true
    rt.browser.readPage = async () => {
      throw new Error('browser-unavailable')
    }
    render(<ProfileScreen repo={createRepo(rt.store)} rt={rt} />)
    fireEvent.change(await screen.findByLabelText('Add a link'), {
      target: { value: 'https://github.com/jordan-rivera-demo' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    expect(await screen.findByText(/paste the page text/i)).toBeTruthy()
    expect(screen.queryByText(/Check the link and try again/)).toBeNull()
  })
})

describe('the PDF message says where the character is (review A, finding 9)', () => {
  it('has one sentence for the name and one for the rest', () => {
    expect(NO_PDF_NAME).toBe("PDF can't show some characters in your name. Download Word instead.")
    expect(NO_PDF_LINE).toBe("PDF can't show some characters in this resume. Download Word instead.")
  })
})
