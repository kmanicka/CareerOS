import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { localRuntime, type LocalRuntime } from '../../runtime/local'
import { FeedbackForm } from './index'

afterEach(cleanup)
const WARN =
  "This opens a public GitHub issue page with your note in its address, so GitHub receives the note when the page opens. Don't include anything private."
const ACCOUNT = "You'll need a GitHub account. Nothing from your profile, jobs or resumes is included."

function open(kind: 'artifact' | 'local' = 'local') {
  const rt: LocalRuntime = localRuntime()
  ;(rt as { kind: string }).kind = kind
  render(<FeedbackForm rt={rt} />)
  return rt
}
const box = () => screen.getByLabelText('Your note') as HTMLTextAreaElement
const type = (v: string) => fireEvent.change(box(), { target: { value: v } })
const send = () => screen.getByRole('button', { name: 'Open GitHub to send' }) as HTMLButtonElement

describe('Feedback, a section of Settings', () => {
  it('has the kinds with problem chosen, one text box, the preview, the warnings and a pointer to diagnostics', () => {
    open()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'This is exactly what will be sent' })).toBeTruthy()
    expect(
      screen.getByText(
        'Reporting something that went wrong? Copy diagnostics, just below, and paste them into your note.'
      )
    ).toBeTruthy()
    const group = screen.getByRole('group', { name: 'What kind of note is this?' })
    expect(group).toBeTruthy()
    expect((screen.getByLabelText('Something went wrong') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByLabelText('An idea')).toBeTruthy()
    expect(screen.getByLabelText('Something worked well')).toBeTruthy()
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByText(WARN)).toBeTruthy()
    expect(screen.getByText(ACCOUNT)).toBeTruthy()
    expect(screen.getByText('This is exactly what will be sent')).toBeTruthy()
  })

  it('turns the button off for empty or blank text', () => {
    open()
    expect(send().disabled).toBe(true)
    type('  \n\t ')
    expect(send().disabled).toBe(true)
    type('hello')
    expect(send().disabled).toBe(false)
  })

  it('opens the address once and keeps the note', () => {
    const rt = open()
    fireEvent.click(screen.getByLabelText('An idea'))
    type('Add dark mode & more #1')
    fireEvent.click(send())
    expect(rt.opened).toHaveLength(1)
    const u = new URL(rt.opened[0])
    expect(u.origin + u.pathname).toBe('https://github.com/kmanicka/CareerOS/issues/new')
    expect(u.searchParams.get('labels')).toBe('idea')
    expect(u.searchParams.get('body')).toBe(
      `Kind: An idea\n\nAdd dark mode & more #1\n\n---\nCareerOS ${__APP_VERSION__} · local`
    )
    expect(screen.getByText('GitHub opened in your browser. Press Submit there to post it.')).toBeTruthy()
    expect(box().value).toBe('Add dark mode & more #1')
    fireEvent.click(screen.getByRole('button', { name: 'Write another' }))
    expect(box().value).toBe('')
    expect(screen.queryByText('GitHub opened in your browser. Press Submit there to post it.')).toBeNull()
  })

  it('says artifact for the Claude app and local otherwise', () => {
    const a = open('artifact')
    type('x')
    fireEvent.click(send())
    expect(new URL(a.opened[0]).searchParams.get('body')).toMatch(/· artifact$/)
    cleanup()
    const l = open('local')
    type('x')
    fireEvent.click(send())
    expect(new URL(l.opened[0]).searchParams.get('body')).toMatch(/· local$/)
  })

  it('clears "GitHub opened" when the kind changes, and keeps the status region in place', () => {
    open()
    type('A note')
    fireEvent.click(send())
    expect(screen.getByRole('status').textContent).toBe('GitHub opened in your browser. Press Submit there to post it.')
    fireEvent.click(screen.getByLabelText('An idea'))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('shows a preview equal to the decoded title and body', () => {
    const rt = open()
    const text = 'Trouble with % and + and & and #\nsecond line тест'
    type(text)
    const preview = screen.getByTestId('preview')
    expect(screen.getByTestId('preview-title').textContent).toBe('Trouble with % and + and & and # second line тест')
    expect(screen.getByTestId('preview-body').textContent).toBe(
      `Kind: Something went wrong\n\n${text}\n\n---\nCareerOS ${__APP_VERSION__} · local`
    )
    expect(preview).toBeTruthy()
    fireEvent.click(send())
    const u = new URL(rt.opened[0])
    expect(screen.getByTestId('preview-title').textContent).toBe(u.searchParams.get('title'))
    expect(screen.getByTestId('preview-body').textContent).toBe(u.searchParams.get('body'))
  })

  it('warns about length only past 3,600 characters, and cuts a 10,000 character note', () => {
    const rt = open()
    const NOTE = 'Long notes are cut at 4,000 characters.'
    type('a'.repeat(3600))
    expect(screen.queryByText(NOTE)).toBeNull()
    type('a'.repeat(3601))
    expect(screen.getByText(NOTE)).toBeTruthy()
    type('word '.repeat(2000))
    fireEvent.click(send())
    expect(rt.opened[0].length).toBeLessThan(8000)
  })
})

describe('Feedback cannot reach career data', () => {
  it('imports nothing from the model or the other features', () => {
    const dir = __dirname
    const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f))
    expect(files).toContain('FeedbackForm.tsx')
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8')
      const imports = [...src.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
      for (const spec of imports) {
        expect(spec, `${f} imports ${spec}`).not.toMatch(/(^|\/)model(\/|$)/)
        expect(spec, `${f} imports ${spec}`).not.toMatch(/features\/(profile|targets|fit|resume|linkedin)/)
        expect(spec, `${f} imports ${spec}`).not.toMatch(/^\.\.\/(profile|targets|fit|resume|linkedin)(\/|$)/)
      }
    }
  })
})
