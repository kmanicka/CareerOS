// The learning log and proposed facts (#531, PRD v2.5 8.2, docs/design/2.5/learn.html frames 3, 6, 8 and 11): add a
// line, checked in place; a finished outcome offered as a fact waits for the person's OK, in their own words, and is
// never used before they confirm it.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { checkLine, quoteInSource } from '../../honesty/checks'
import type { Rec } from '../../model/types'
import { aLogEntry, aPath, aRecord, failPuts, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LearnScreen } from './index'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const TODAY = new Date(2026, 11, 3, 15, 0)
const WHAT = 'Designed a rate limiter for a multi-region payments API and wrote up the trade-offs.'
const PATH = aPath({ id: 'path_design', goal: 'System design at staff level' })

async function open(data: StoreData = {}) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, data)
  const view = renderWithStore({ rt, repo }, ({ repo }) => <LearnScreen repo={repo} today={() => TODAY} />)
  await screen.findByRole('heading', { level: 1 })
  return view
}

/** Opens Add to the log from the page header. */
async function addForm() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Add to the log' })[0])
  return screen.findByRole('dialog', { name: 'Add to the log' })
}
const type = (d: HTMLElement, label: string | RegExp, value: string) =>
  fireEvent.change(within(d).getByLabelText(label), { target: { value } })
const save = (d: HTMLElement) => fireEvent.click(within(d).getByRole('button', { name: 'Save to the log' }))
const waiting = () => screen.findByRole('group', { name: 'Offered as a fact, needs your OK' })

describe('the learning log', () => {
  it('with nothing logged, says what the log is for, and Add to the log works from the start', async () => {
    await open()
    expect(await screen.findByText(/Learned or built something already\? Add it to the log\./)).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Your learning log' })).toBeNull()
    expect(await addForm()).toBeTruthy()
  })

  it('lists the log newest first: the day, the hours, what, the link and the path', async () => {
    await open({
      learningPaths: [PATH],
      learnLog: [
        aLogEntry({ id: 'log_a', date: '2026-11-20', hours: 4, what: 'Read the guide.' }),
        aLogEntry({
          id: 'log_b',
          date: '2026-12-02',
          hours: 2.5,
          what: WHAT,
          link: 'https://github.com/me/ratelimiter-notes',
          pathId: PATH.id
        })
      ]
    })
    const log = await screen.findByRole('group', { name: 'Your learning log' })
    expect(log.textContent).toContain('What you learned or built: 6.5 hours since Nov 20.')
    const [first, second] = within(log).getAllByRole('listitem')
    expect(first.textContent).toContain('Dec 2')
    expect(first.textContent).toContain('2.5 hours')
    expect(first.textContent).toContain(WHAT)
    expect(first.textContent).toContain('System design at staff level')
    const link = within(first).getByRole('link', { name: /github.com\/me\/ratelimiter-notes/ })
    expect(link.getAttribute('href')).toBe('https://github.com/me/ratelimiter-notes')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(second.textContent).toContain('Read the guide.')
  })

  it('checks the form in place and keeps what was typed', async () => {
    const { repo } = await open()
    const d = await addForm()
    type(d, 'Hours', '2.25')
    type(d, /What you learned or built/, WHAT)
    type(d, 'Link (optional)', 'github.com/me/notes')
    save(d)
    expect(await within(d).findByText('Not saved yet: fix what’s marked. Everything else is kept.')).toBeTruthy()
    expect(within(d).getByLabelText('Hours').getAttribute('aria-invalid')).toBe('true')
    type(d, 'Hours', '2.5')
    save(d)
    expect(await within(d).findByText('A link needs to start with https://')).toBeTruthy()
    expect((within(d).getByLabelText(/What you learned or built/) as HTMLTextAreaElement).value).toBe(WHAT)
    expect(await repo.learnLog.all()).toEqual([])
  })

  it('saves a line to the log, on a path, not offered as a fact', async () => {
    const { repo } = await open({ learningPaths: [PATH] })
    const d = await addForm()
    type(d, 'Hours', '3')
    type(d, /What you learned or built/, 'Six sliding-window problems, timed.')
    fireEvent.change(within(d).getByLabelText('Path'), { target: { value: PATH.id } })
    save(d)
    expect(await screen.findByText('Added to your log.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [entry] = await repo.learnLog.all()
    expect(entry).toMatchObject({ date: '2026-12-03', hours: 3, pathId: PATH.id })
    expect(entry.factId).toBeUndefined()
    expect(await repo.records.all()).toEqual([])
    expect(screen.queryByRole('group', { name: 'Offered as a fact, needs your OK' })).toBeNull()
  })

  it('says so when the save fails, and keeps the drawer open', async () => {
    const { rt } = await open()
    failPuts(rt, 'learnLog')
    const d = await addForm()
    type(d, 'Hours', '1')
    type(d, /What you learned or built/, 'Read a chapter.')
    save(d)
    expect(await within(d).findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Add to the log' })).toBeTruthy()
  })
})

describe('a finished outcome offered as a fact (honesty)', () => {
  async function offer() {
    const view = await open()
    const d = await addForm()
    type(d, 'Hours', '2.5')
    type(d, /What you learned or built/, WHAT)
    type(d, 'Link (optional)', 'https://github.com/me/ratelimiter-notes')
    const box = within(d).getByRole('checkbox', { name: /offer it as a fact for my profile/ })
    expect(box.getAttribute('aria-describedby')).toBeTruthy()
    expect((box as HTMLInputElement).checked).toBe(false)
    fireEvent.click(box)
    save(d)
    expect(await screen.findByText('Added to your log. The fact waits for your OK there.')).toBeTruthy()
    return view
  }

  it('becomes a proposed fact in the person’s own words, waiting for their OK and never used until then', async () => {
    const { repo } = await offer()
    const [entry] = await repo.learnLog.all()
    const rec = (await repo.records.get(entry.factId!))!
    expect(rec).toMatchObject({ kind: 'achievement', text: WHAT, prov: { quote: WHAT, review: 'unreviewed' } })
    // Its source is what the person typed: the quote is there word for word.
    const src = (await repo.sources.get(rec.prov.sourceId))!
    expect(src).toMatchObject({ kind: 'typed', name: 'Typed by you' })
    expect(quoteInSource(rec.prov.quote, src.text)).toBe(true)
    // A resume line resting on it waits for the person to confirm it.
    const byId = new Map<string, Rec>([[rec.id, rec]])
    expect(checkLine({ text: WHAT, restsOn: [rec.id] }, byId)).toEqual({ ok: true, needsConfirm: true })

    const block = await waiting()
    expect(block.textContent).toContain('Needs your OK')
    expect(block.textContent).toContain('Offered as a fact for your profile')
    expect(block.textContent).toContain(WHAT)
    expect(block.textContent).toContain('Until you confirm it, it’s never used in a resume or a claim.')
  })

  it('Confirm the fact confirms it: it shows as on the profile, and is logged as confirmed', async () => {
    const { repo } = await offer()
    fireEvent.click(within(await waiting()).getByRole('button', { name: 'Confirm the fact' }))
    expect(await screen.findByText('Confirmed. It’s on your profile now.')).toBeTruthy()
    const [entry] = await repo.learnLog.all()
    expect((await repo.records.get(entry.factId!))!.prov.review).toBe('confirmed')
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Offered as a fact, needs your OK' })).toBeNull())
    const line = within(screen.getByRole('group', { name: 'Your learning log' })).getByRole('listitem')
    expect(line.textContent).toContain('Confirmed')
    expect(line.textContent).toContain('On your profile')
    expect((await repo.activity.since()).map((e) => e.kind)).toContain('fact-confirmed')
  })

  it('Edit the words changes the fact, in the person’s words, and it still waits for their OK', async () => {
    const { repo } = await offer()
    fireEvent.click(within(await waiting()).getByRole('button', { name: 'Edit the words' }))
    const form = await screen.findByRole('form', { name: 'Edit the words' })
    const words = within(form).getByLabelText(/The fact, in your words/)
    expect((words as HTMLTextAreaElement).value).toBe(WHAT)
    fireEvent.change(words, { target: { value: ' ' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save the words' }))
    expect(await within(form).findByText('Write the fact in up to 300 characters.')).toBeTruthy()
    const mine = 'Designed a multi-region rate limiter (side project).'
    fireEvent.change(words, { target: { value: mine } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save the words' }))
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Edit the words' })).toBeNull())
    const [entry] = await repo.learnLog.all()
    const rec = (await repo.records.get(entry.factId!))!
    expect(rec).toMatchObject({ text: mine, prov: { quote: mine, review: 'unreviewed' } })
    expect(quoteInSource(mine, (await repo.sources.get(rec.prov.sourceId))!.text)).toBe(true)
    // The log keeps its own words.
    expect(entry.what).toBe(WHAT)
    expect((await waiting()).textContent).toContain(mine)
  })

  it('Keep it in the log only takes the proposed fact away, and Undo offers it again', async () => {
    const { repo } = await offer()
    const [before] = await repo.learnLog.all()
    fireEvent.click(within(await waiting()).getByRole('button', { name: 'Keep it in the log only' }))
    expect(await screen.findByText('Kept in the log only. It isn’t offered as a fact.')).toBeTruthy()
    expect(await repo.records.get(before.factId!)).toBeNull()
    expect((await repo.learnLog.all())[0].factId).toBeUndefined()
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Offered as a fact, needs your OK' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await waiting()).toBeTruthy()
    expect((await repo.learnLog.all())[0].factId).toBe(before.factId)
    expect((await repo.records.get(before.factId!))!.prov.review).toBe('unreviewed')
  })

  it('a fact the person rejected on their profile leaves the line as the log only', async () => {
    const rec = aRecord('achievement', { id: 'rec_1', text: WHAT, review: 'rejected' })
    await open({ records: [rec], learnLog: [aLogEntry({ what: WHAT, factId: 'rec_1' })] })
    const line = within(await screen.findByRole('group', { name: 'Your learning log' })).getByRole('listitem')
    expect(line.textContent).toContain(WHAT)
    expect(line.textContent).not.toContain('Needs your OK')
    expect(line.textContent).not.toContain('Confirmed')
  })
})
