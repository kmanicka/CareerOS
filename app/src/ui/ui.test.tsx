import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  Banner,
  Button,
  Drawer,
  Empty,
  Entry,
  EntryList,
  Field,
  Menu,
  MenuItem,
  Redline,
  Stepper,
  Tag,
  TextArea,
  ToastHost,
  useToast
} from './index'
import { wordDiff } from './wordDiff'
import { Gallery } from './Gallery'

afterEach(cleanup)

describe('wordDiff', () => {
  it('marks the changed word', () => {
    expect(wordDiff('a b c', 'a x c')).toEqual([
      { op: 'same', text: 'a ' },
      { op: 'del', text: 'b' },
      { op: 'ins', text: 'x' },
      { op: 'same', text: ' c' }
    ])
  })
  it('handles empty sides', () => {
    expect(wordDiff('', 'new text')).toEqual([{ op: 'ins', text: 'new text' }])
    expect(wordDiff('old', '')).toEqual([{ op: 'del', text: 'old' }])
  })
})

describe('Entry', () => {
  it('renders the margin mark class when marked', () => {
    const { container } = render(
      <EntryList>
        <Entry title="Senior engineer" meta="Acme, 2021 to now" marked tags={<Tag tone="new">New</Tag>} />
        <Entry title="Engineer" meta="Beta" />
      </EntryList>
    )
    const entries = container.querySelectorAll('.entry')
    expect(entries[0].classList.contains('marked')).toBe(true)
    expect(entries[1].classList.contains('marked')).toBe(false)
    expect(screen.getByText('New').className).toContain('new')
  })
  it('opens and closes its body', () => {
    render(
      <Entry title="Role">
        <p>Details</p>
      </Entry>
    )
    expect(screen.queryByText('Details')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Role/ }))
    expect(screen.getByText('Details')).toBeTruthy()
  })
})

describe('Redline', () => {
  it('renders del and ins elements', () => {
    const { container } = render(<Redline before="led a team" after="led the team" />)
    expect(container.querySelector('del')?.textContent).toBe('a')
    expect(container.querySelector('ins')?.textContent).toBe('the')
  })
})

describe('Button', () => {
  it('is a real button and honours disabled', () => {
    const calls: number[] = []
    render(
      <Button disabled onClick={() => calls.push(1)}>
        Save
      </Button>
    )
    const b = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(b.tagName).toBe('BUTTON')
    expect(b.disabled).toBe(true)
    fireEvent.click(b)
    expect(calls).toEqual([])
  })
  it('applies variant and size classes', () => {
    render(
      <Button variant="primary" size="lg">
        Go
      </Button>
    )
    const b = screen.getByRole('button', { name: 'Go' })
    expect(b.className).toContain('primary')
    expect(b.className).toContain('lg')
    expect(b.getAttribute('type')).toBe('button')
  })
})

function DrawerHarness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Drawer title="Review" onClose={() => setOpen(false)} footer={<Button>Apply</Button>}>
          <input aria-label="inside" />
        </Drawer>
      )}
    </>
  )
}

describe('Drawer', () => {
  it('closes on Escape and returns focus to the opener', () => {
    render(<DrawerHarness />)
    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Review' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })
  it('keeps Tab inside the drawer', () => {
    render(<DrawerHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    const apply = screen.getByRole('button', { name: 'Apply' })
    apply.focus()
    fireEvent.keyDown(apply, { key: 'Tab' })
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(apply)
  })
})

describe('Menu', () => {
  it('opens, closes on Escape and returns focus to the trigger', () => {
    render(
      <Menu label="Actions">
        <MenuItem onSelect={() => {}}>Rename</MenuItem>
      </Menu>
    )
    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Rename' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
  it('selecting an item closes the menu', () => {
    let hit = 0
    render(
      <Menu label="Actions">
        <MenuItem onSelect={() => hit++}>Rename</MenuItem>
      </Menu>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    expect(hit).toBe(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

function ToastHarness() {
  const toast = useToast()
  return <button onClick={() => toast.show('Saved')}>Say</button>
}

describe('Toast', () => {
  it('shows a message in the host', () => {
    render(
      <>
        <ToastHost />
        <ToastHarness />
      </>
    )
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Say' }))
    })
    expect(screen.getByRole('status').textContent).toContain('Saved')
  })
  it('runs an action such as Undo and closes', () => {
    let undone = 0
    function WithAction() {
      const toast = useToast()
      return <button onClick={() => toast.show('Removed', { label: 'Undo', run: () => undone++ })}>Remove</button>
    }
    render(
      <>
        <ToastHost />
        <WithAction />
      </>
    )
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undone).toBe(1)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })
})

describe('Field, Empty, Banner, Stepper', () => {
  it('labels fields and reports edits', () => {
    let v = ''
    render(
      <>
        <Field label="Title" value="" onChange={(x) => (v = x)} />
        <TextArea label="Notes" value="" onChange={() => {}} />
      </>
    )
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Hi' } })
    expect(v).toBe('Hi')
    expect(screen.getByLabelText('Notes').tagName).toBe('TEXTAREA')
  })
  it('Empty renders title and action', () => {
    render(<Empty title="Nothing yet" action={<Button>Add</Button>} />)
    expect(screen.getByText('Nothing yet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy()
  })
  it('Banner error is an alert', () => {
    render(<Banner tone="error">Could not read the file.</Banner>)
    expect(screen.getByRole('alert').textContent).toContain('Could not read')
  })
  it('Stepper marks the current step', () => {
    render(<Stepper steps={['Sources', 'Facts', 'Target']} current={1} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[1].getAttribute('aria-current')).toBe('step')
    expect(items[0].className).toContain('done')
    expect(items[2].className).toContain('todo')
  })
})

describe('Gallery', () => {
  it('renders every component and toggles the theme on html', () => {
    render(<Gallery />)
    expect(document.querySelector('.redline del')).toBeTruthy()
    expect(document.querySelector('.entry.marked')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    fireEvent.click(screen.getByRole('button', { name: 'Light' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})
