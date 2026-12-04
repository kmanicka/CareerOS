// Settings, Pace: "Tell me when a briefing arrives" (#540), only in the installed window, off until turned on and allowed.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRepo } from '../../model/repo'
import { localRuntime } from '../../runtime/local'
import type { NotifyState, Runtime } from '../../runtime/types'
import { Announcer } from '../../ui'
import { SettingsScreen } from './index'

const NOW = new Date('2026-11-26T12:00:00Z')
const SWITCH = { name: /Tell me when a briefing arrives/ }

function open(notifications?: Partial<Runtime['notifications']>) {
  const rt = localRuntime()
  if (notifications) rt.notifications = { ...rt.notifications, available: async () => true, ...notifications }
  const repo = createRepo(rt.store)
  render(
    <>
      <SettingsScreen repo={repo} rt={rt} today={() => NOW} />
      <Announcer />
    </>
  )
  return { repo }
}

afterEach(cleanup)

describe('Tell me when a briefing arrives', () => {
  it('is not shown where the installed window can’t notify', async () => {
    open()
    await screen.findByText('Quieter mode')
    expect(screen.queryByRole('switch', SWITCH)).toBeNull()
  })

  it('is off by default, asks from the click, and is on only once allowed', async () => {
    let state: NotifyState = 'prompt'
    const ask = vi.fn(async (): Promise<NotifyState> => (state = 'granted'))
    const { repo } = open({ state: async () => state, ask })
    const sw = (await screen.findByRole('switch', SWITCH)) as HTMLInputElement
    expect(sw.checked).toBe(false)
    expect(screen.getByText('A desktop notification in the installed app. It never shows what the briefing says.'))
    fireEvent.click(sw)
    await waitFor(() => expect(sw.checked).toBe(true))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(await repo.prefs()).toMatchObject({ notify: true, notifySince: NOW.toISOString() })
    fireEvent.click(sw)
    await waitFor(() => expect(sw.checked).toBe(false))
    expect((await repo.prefs()).notify).toBe(false)
  })

  it('stays off and says where to allow it when the person said no', async () => {
    const { repo } = open({ state: async () => 'prompt', ask: async () => 'denied' })
    const sw = (await screen.findByRole('switch', SWITCH)) as HTMLInputElement
    fireEvent.click(sw)
    const said =
      'Notifications are turned off for CareerOS. You can allow them in its permissions in the Claude desktop app.'
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe(said))
    expect(screen.getByText(said, { selector: 'p' })).toBeTruthy()
    expect(sw.checked).toBe(false)
    expect((await repo.prefs()).notify).toBeUndefined()
  })

  it('reads Off while the permission is not granted, even if it was turned on', async () => {
    const { repo } = open({ state: async () => 'prompt' })
    await repo.setPrefs({ notify: true })
    cleanup()
    const rt = localRuntime()
    rt.notifications = { ...rt.notifications, available: async () => true, state: async () => 'prompt' }
    render(<SettingsScreen repo={repo} rt={rt} today={() => NOW} />)
    const sw = (await screen.findByRole('switch', SWITCH)) as HTMLInputElement
    expect(sw.checked).toBe(false)
  })
})
