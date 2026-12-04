import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { TabBar } from './TabBar'

afterEach(cleanup)

const tab = (id: string, extra = {}) => ({ id, label: id, href: `#/${id}`, icon: <svg aria-hidden />, ...extra })

it('shows a count on a tab, hidden from screen readers, who hear its note instead', () => {
  render(
    <TabBar label="Main sections" tabs={[tab('Today', { count: '3', note: ', 3 new from Claude' }), tab('Jobs')]} />
  )
  const today = screen.getByRole('link', { name: 'Today, 3 new from Claude' })
  const count = within(today).getByText('3')
  expect(count.getAttribute('aria-hidden')).toBe('true')
  expect(count.className).toBe('tab-count')
  expect(screen.getByRole('link', { name: 'Jobs' }).querySelector('.tab-count')).toBeNull()
})

it('marks More only while one of its pages shows, and adds its note then', () => {
  const more = (current: boolean) => ({
    label: 'More',
    icon: <svg aria-hidden />,
    tabs: [tab('Coaches', { current })],
    note: ', showing Coaches'
  })
  const { rerender } = render(
    <TabBar label="Main sections" tabs={[tab('Today', { current: true })]} more={more(false)} />
  )
  expect(screen.getByRole('button', { name: 'More' }).classList.contains('is-current')).toBe(false)
  rerender(<TabBar label="Main sections" tabs={[tab('Today')]} more={more(true)} />)
  expect(screen.getByRole('button', { name: 'More, showing Coaches' }).classList.contains('is-current')).toBe(true)
})
