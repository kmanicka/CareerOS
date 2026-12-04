import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { coachSees, HOW_KNOWN } from '../../domain/contacts'
import type { Contact } from '../../model/types'
import { AT, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { ContactScreen } from './index'

const notToolRegistry = (f: string) =>
  !/[\\/]ai[\\/](?:tools[\\/]|policy\.ts$|state\.ts$|reads\.ts$|inbox\.ts$)/.test(f)

async function openContact(c: Contact) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, {})
  await repo.contacts.put(c)
  const view = renderWithStore({ rt, repo }, ({ repo }) => <ContactScreen repo={repo} id={c.id} />)
  await screen.findByRole('heading', { level: 1, name: c.name })
  return view
}

afterEach(cleanup)

// Design 25 (#213), on the contact's page since #524: how you know them from a fixed list, a private note never sent
// to Claude, and what a coach sees.

const priya: Contact = {
  id: 'contact_1',
  name: 'Priya Shah',
  company: 'Acme',
  how: 'Worked together',
  addedAt: AT,
  updatedAt: AT
}

describe('a contact', () => {
  it('picks how you know them from a fixed list, and keeps a private note marked as never sent to Claude', async () => {
    const { repo } = await openContact(priya)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const form = await screen.findByRole('dialog', { name: 'Edit Priya Shah' })
    const how = within(form).getByLabelText('How you know them') as HTMLSelectElement
    expect([...how.options].map((o) => o.textContent).slice(1)).toEqual([...HOW_KNOWN])
    expect(within(form).getByText('Never sent to Claude, and never put in a draft.')).toBeTruthy()
    fireEvent.change(within(form).getByLabelText('Private note'), { target: { value: 'Owes me a coffee' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }))
    const note = await screen.findByRole('group', { name: 'Private note' })
    expect(within(note).getByText('Owes me a coffee')).toBeTruthy()
    expect(within(note).getByText('Never sent to Claude, and never put in a draft.')).toBeTruthy()
    await waitFor(async () => expect((await repo.contacts.get('contact_1'))?.note).toBe('Owes me a coffee'))
  })

  it('gives a coach only its id and company', () => {
    expect(coachSees({ ...priya, note: 'private', role: 'engineer', tags: ['x'], warmth: 'close' })).toEqual({
      id: 'contact_1',
      company: 'Acme'
    })
  })

  it('is never read by anything that talks to Claude', () => {
    const files: string[] = []
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) files.push(p)
      }
    }
    walk(join(__dirname, '../../ai'))
    // The 2.0b tool registry (ai/tools/) and the policy table name the contact tools; tools.test.ts shows no name or
    // note ever comes out of them (#326). The state summary (ai/state.ts) names a contact by id; state.test.ts shows
    // no name or note comes out of it (#513). What a coach may read (ai/reads.ts) only takes contacts out of a turn;
    // reads.test.ts and redteam.charter.test.ts show none goes to a coach that may not read the network (#522).
    // Nor the network log, whose notes are private (#525): proposeInteraction (ai/tools/) reads only the contacts, and
    // gives back an id and what happened. The inbox's check (ai/inbox.ts, #533) never talks to Claude: it reads the
    // contacts only to know which ids exist and to allow a contact's own name in a why that Claude wrote outside.
    for (const f of files.filter(notToolRegistry))
      expect(readFileSync(f, 'utf8')).not.toMatch(/\bcontacts\b|\bContact\b|contactId|\binteractions\b|\bInteraction\b/)
  })
})
