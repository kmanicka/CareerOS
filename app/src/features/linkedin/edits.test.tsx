import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import answer from '../../../fixtures/ai/writeLinkedInEdits.jordan.json'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo, type Repo } from '../../model/repo'
import type { Rec, Target } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import { NO_PROFILE } from '../../domain/profile'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { ProfileScreen } from '../profile'
import { EditsPanel } from './EditsPanel'
import { CHANGED, COPY_FAILED, FOOTNOTE, GONE, NEED_LINKEDIN, NEED_TARGET } from './copy'
import { snapshotFrom, type Snapshot, type StoredEdits } from './edits'
import { PROFILE_URL, linkedInRuntime } from '../../test/fixtures/linkedinFixtures'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const SAVE_FAILED = "That didn't save. Check your connection and try again."
const fresh = () =>
  JSON.parse(JSON.stringify(answer)) as { edits: { field: string; proposed: string; restsOn: string[] }[] }
const T1: Target = { ...TARGET, tier: 1 }
const T2: Target = { ...TARGET, id: 'tgt_init', company: 'Initech', role: 'Product Lead, Billing', tier: 2 }
const SNAP: Snapshot = {
  headline: 'Senior Product Manager, Monetization at Northwind Labs',
  about:
    'Senior product manager with eight years in B2B software.\n\nI grow teams through coaching and ship pricing changes that move revenue.',
  positions: [
    {
      recordId: 'rec_pos_senior',
      title: 'Senior Product Manager, Monetization',
      organization: 'Northwind Labs',
      description:
        'Own pricing and packaging for the self-serve and sales-led plans. Led the move to usage-based pricing for 4,100 accounts.'
    },
    {
      recordId: 'rec_pos_dash',
      title: 'Product Manager, Dashboards',
      organization: 'Acme Analytics',
      description: 'Built dashboards for analysts.'
    }
  ],
  takenAt: '2026-11-10T00:00:00.000Z',
  sourceId: 'src_li'
}

interface Opts {
  reply?: unknown
  records?: Rec[]
  targets?: Target[]
  snapshot?: Snapshot | null
}
async function setup(o: Opts = {}) {
  const prompts: string[] = []
  const rt = localRuntime({
    ai: {
      writeLinkedInEdits: ((p: string) => {
        prompts.push(p)
        const r = 'reply' in o ? o.reply : fresh()
        const v = typeof r === 'function' ? (r as (p: string) => unknown)(p) : r
        if (v instanceof AiError) throw v
        return v
      }) as never
    }
  })
  const repo = createRepo(rt.store)
  for (const r of o.records ?? RESUME_RECORDS) await repo.records.put(r)
  for (const t of o.targets ?? [T1]) await repo.targets.put(t)
  if (o.snapshot !== null) await repo.meta.put('linkedin', o.snapshot ?? SNAP)
  const mount = () => render(<EditsPanel repo={repo} rt={rt} />)
  return { rt, repo, prompts, mount }
}
const write = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
  await screen.findByRole('list', { name: 'LinkedIn edits' })
}
const row = (name: string) => screen.getByRole('heading', { name }).closest('li') as HTMLElement
const stored = async (repo: Repo) => (await repo.meta.get<StoredEdits>('linkedinEdits'))!

let clipboard: { writeText: ReturnType<typeof vi.fn> }
beforeEach(() => {
  clipboard = { writeText: vi.fn(async () => {}) }
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })
})

describe('the snapshot of the current LinkedIn text', () => {
  const profile = {
    vanity: 'x',
    url: PROFILE_URL,
    intro: { firstName: 'Jordan', lastName: 'Rivera', headline: ' Senior PM ', location: '' },
    about: 'About me',
    experience: [
      { title: 'senior product manager, monetization ', company: ' NORTHWIND LABS', description: 'Own pricing.' },
      { title: 'Product Manager, Growth', company: 'Northwind Labs', description: 'Raised conversion.' },
      { title: 'Product Manager, Growth', company: 'Northwind Labs', description: 'A second stint.' },
      { title: 'Astronaut', company: 'Nowhere Inc', description: 'Flew.' }
    ]
  } as never
  it('keeps the headline, About and each description, and matches positions by organisation and title, ignoring case and spaces', () => {
    const snap = snapshotFrom(profile, RESUME_RECORDS, 'src_li', '2026-11-10T00:00:00.000Z')
    expect(snap).toMatchObject({
      headline: 'Senior PM',
      about: 'About me',
      takenAt: '2026-11-10T00:00:00.000Z',
      sourceId: 'src_li'
    })
    expect(snap.positions.map((p) => [p.recordId, p.description])).toEqual([
      ['rec_pos_senior', 'Own pricing.'],
      ['rec_pos_growth', 'Raised conversion.'],
      [undefined, 'A second stint.'],
      [undefined, 'Flew.']
    ])
  })
  it('does not match a position record that is rejected', () => {
    const records = RESUME_RECORDS.map((r) =>
      r.id === 'rec_pos_senior' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r
    )
    expect(snapshotFrom(profile, records, 'src_li').positions[0].recordId).toBeUndefined()
  })
})

describe('a LinkedIn import saves the snapshot', () => {
  it('writes headline, About and position descriptions with the records they match, and the source', async () => {
    const rt = linkedInRuntime()
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={async () => {}} />)
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: PROFILE_URL } })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    await screen.findByText(/Added 11 records from your LinkedIn profile/)
    const snap = (await repo.meta.get<Snapshot>('linkedin'))!
    const src = (await repo.sources.all())[0]
    const recs = await repo.records.all()
    expect(snap.sourceId).toBe(src.id)
    expect(snap.headline).toContain('Senior Product Manager, Monetization')
    expect(snap.about).toContain('eight years in B2B software')
    const senior = snap.positions.find((p) => p.title === 'Senior Product Manager, Monetization')!
    expect(senior.description).toContain('usage-based pricing for 4,100 accounts')
    expect(senior.organization).toBe('Northwind Labs')
    expect(recs.find((r) => r.id === senior.recordId)).toMatchObject({
      kind: 'position',
      title: 'Senior Product Manager, Monetization'
    })
    expect(snap.positions.every((p) => p.recordId && recs.some((r) => r.id === p.recordId))).toBe(true)
    expect(Date.parse(snap.takenAt)).not.toBeNaN()
  })
  it('shows the panel under a "LinkedIn" heading on the Profile screen, and the panel sees the new snapshot without a reload', async () => {
    const rt = linkedInRuntime()
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={async () => {}} />)
    const section = await screen.findByRole('region', { name: 'LinkedIn' })
    expect(within(section).getByRole('heading', { name: 'LinkedIn' })).toBeTruthy()
    expect(within(section).getByText(NEED_LINKEDIN)).toBeTruthy()
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: PROFILE_URL } })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    await screen.findByText(/Added 11 records/)
    await waitFor(() =>
      expect(within(screen.getByRole('region', { name: 'LinkedIn' })).queryByText(NEED_LINKEDIN)).toBeNull()
    )
    expect(within(screen.getByRole('region', { name: 'LinkedIn' })).getByText(NEED_TARGET)).toBeTruthy()
  })
})

describe('with no LinkedIn text yet', () => {
  it('asks for an import or a paste, and makes no call', async () => {
    const { mount, prompts } = await setup({ snapshot: null })
    mount()
    expect(await screen.findByText(NEED_LINKEDIN)).toBeTruthy()
    expect(NEED_LINKEDIN).toBe('Import your LinkedIn profile first, or paste your current headline and About here.')
    expect(screen.queryByRole('button', { name: 'Write edits for my target jobs' })).toBeNull()
    expect(prompts).toEqual([])
  })
  it('saves a pasted headline and About as the snapshot, with no position descriptions', async () => {
    const { mount, repo } = await setup({ snapshot: null })
    mount()
    const save = await screen.findByRole('button', { name: 'Save your LinkedIn text' })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Your current headline'), { target: { value: 'Product manager' } })
    fireEvent.change(screen.getByLabelText('Your current About'), { target: { value: 'I build products.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save your LinkedIn text' }))
    await screen.findByRole('button', { name: 'Write edits for my target jobs' })
    expect(await repo.meta.get('linkedin')).toMatchObject({
      headline: 'Product manager',
      about: 'I build products.',
      positions: []
    })
    expect(screen.queryByText(NEED_LINKEDIN)).toBeNull()
  })
  it('shows the save banner when the paste does not save', async () => {
    const { mount, repo } = await setup({ snapshot: null })
    repo.meta.put = async () => {
      throw new Error('disk full')
    }
    mount()
    fireEvent.change(await screen.findByLabelText('Your current headline'), { target: { value: 'Product manager' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save your LinkedIn text' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect(screen.getByText(NEED_LINKEDIN)).toBeTruthy()
  })
})

describe('the jobs Claude is given', () => {
  it('says to add a job first, and makes no call, when there are no jobs', async () => {
    const { mount, prompts } = await setup({ targets: [] })
    mount()
    expect(await screen.findByText("Add a job you're aiming for first.")).toBeTruthy()
    expect(NEED_TARGET).toBe("Add a job you're aiming for first.")
    expect(screen.queryByRole('button', { name: 'Write edits for my target jobs' })).toBeNull()
    expect(prompts).toEqual([])
  })
  it('sends every tier 1 job and no other', async () => {
    const { mount, prompts } = await setup({ targets: [T1, T2] })
    mount()
    await write()
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).toContain('Senior Product Manager, Payments at Acme')
    expect(prompts[0]).not.toContain('Initech')
  })
  it('sends every job when none is tier 1', async () => {
    const { mount, prompts } = await setup({ targets: [{ ...T1, tier: 3 }, T2] })
    mount()
    await write()
    expect(prompts[0]).toContain('Acme')
    expect(prompts[0]).toContain('Initech')
  })
  it('sends only non-rejected records, and only positions the snapshot matches', async () => {
    const snapshot = { ...SNAP, positions: [{ ...SNAP.positions[0] }, { ...SNAP.positions[1], recordId: undefined }] }
    const { mount, prompts } = await setup({ snapshot })
    mount()
    await write()
    expect(prompts[0]).not.toContain('rec_rejected')
    expect(prompts[0]).not.toContain('Kubernetes')
    expect(prompts[0]).toContain('Led the move to usage-based pricing for 4,100 accounts.')
    expect(prompts[0]).not.toContain('Built dashboards for analysts.')
  })
  it('says the profile is empty, and makes no call, when no record is usable', async () => {
    const { mount, prompts } = await setup({ records: [] })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(NO_PROFILE)).toBeTruthy()
    expect(prompts).toEqual([])
  })
})

describe('the list of edits', () => {
  it('shows each edit with the field in words, a redline of the current text against the proposed, and a Copy button', async () => {
    const { mount } = await setup()
    mount()
    await write()
    const items = within(screen.getByRole('list', { name: 'LinkedIn edits' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    const headline = row('Headline')
    const text = (sel: string) => [...headline.querySelectorAll(sel)].map((n) => n.textContent).join(' ')
    expect(text('del')).toContain('Monetization')
    expect(text('del')).toContain('Labs')
    expect(text('ins')).toContain('Pricing')
    expect(text('ins')).toContain('packaging')
    expect(within(row('About')).getByRole('button', { name: 'Copy: About' })).toBeTruthy()
    expect(
      within(row('Senior Product Manager, Monetization at Northwind Labs')).getByRole('button', {
        name: 'Copy: Senior Product Manager, Monetization at Northwind Labs'
      })
    ).toBeTruthy()
  })
  it('says what each edit rests on, with review state, on request', async () => {
    const { mount } = await setup()
    mount()
    await write()
    const r = row('About')
    expect(within(r).queryByText(/Position: /)).toBeNull()
    fireEvent.click(within(r).getByRole('button', { name: 'What this rests on' }))
    const basis = within(r).getByRole('list', { name: 'What this rests on' })
    expect(within(basis).getByText(/Position: Senior Product Manager, Monetization/)).toBeTruthy()
    expect(within(basis).getAllByText('Not confirmed yet')).toHaveLength(2)
  })
  it('marks an edit "Confirm before using" while any record it rests on is not confirmed, and Confirm clears it', async () => {
    const { mount, repo } = await setup()
    mount()
    await write()
    expect(within(row('Headline')).getByText('Confirm before using')).toBeTruthy()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'What this rests on' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(row('Headline')).queryByText('Confirm before using')).toBeNull())
    expect((await repo.records.get('rec_pos_senior'))!.prov.review).toBe('confirmed')
    expect(within(row('About')).getByText('Confirm before using')).toBeTruthy() // still rests on the pricing achievement
  })
  it('has no mark on an edit that rests only on confirmed records', async () => {
    const records = RESUME_RECORDS.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' as const } }))
    const { mount } = await setup({ records })
    mount()
    await write()
    expect(screen.queryByText('Confirm before using')).toBeNull()
  })
  it('puts the line about applying to LinkedIn under the list', async () => {
    const { mount } = await setup()
    mount()
    await write()
    expect(FOOTNOTE).toBe('Applying these to LinkedIn for you is coming in an update.')
    const list = screen.getByRole('list', { name: 'LinkedIn edits' })
    const note = screen.getByText(FOOTNOTE)
    expect(list.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('saves the edits so they are still there after a reload, with no new call', async () => {
    const { mount, repo, prompts } = await setup()
    const first = mount()
    await write()
    const doc = await stored(repo)
    expect(doc).toMatchObject({ takenAt: SNAP.takenAt })
    expect(doc.edits.map((e) => e.field)).toEqual(['headline', 'about', 'position:rec_pos_senior'])
    expect(Date.parse(doc.createdAt)).not.toBeNaN()
    first.unmount()
    mount()
    expect(await screen.findByRole('list', { name: 'LinkedIn edits' })).toBeTruthy()
    expect(prompts).toHaveLength(1)
    expect(screen.queryByText(CHANGED)).toBeNull()
  })
  it('"Write again" replaces the saved edits', async () => {
    let n = 0
    const { mount, repo } = await setup({
      reply: () => {
        n++
        return n === 1
          ? fresh()
          : { edits: [{ field: 'headline', proposed: 'Senior Product Manager | SQL', restsOn: ['rec_pos_senior'] }] }
      }
    })
    mount()
    await write()
    fireEvent.click(screen.getByRole('button', { name: 'Write again' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'About' })).toBeNull())
    expect((await stored(repo)).edits).toEqual([
      { field: 'headline', proposed: 'Senior Product Manager | SQL', restsOn: ['rec_pos_senior'] }
    ])
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('li-edit'))).toHaveLength(1)
  })
  it('shows only what passes the check, and says how many Claude suggested that the profile does not support', async () => {
    const a = fresh()
    a.edits.push({
      field: 'position:rec_pos_dash',
      proposed: 'Shipped dashboards in Tableau and cut tickets by 40%.',
      restsOn: ['rec_ach_dash']
    })
    a.edits[1].proposed = 'I added $9M ARR in two quarters.'
    const { mount, repo } = await setup({ reply: a })
    mount()
    await write()
    expect(screen.queryByRole('heading', { name: 'About' })).toBeNull()
    expect((await stored(repo)).edits).toHaveLength(2)
    expect(
      screen.getByText(/2 edits Claude suggested were left out because your profile doesn't support them/)
    ).toBeTruthy()
  })
  it('says so when nothing passed', async () => {
    const { mount, repo } = await setup({
      reply: {
        edits: [{ field: 'headline', proposed: 'Senior Product Manager at Globex', restsOn: ['rec_pos_senior'] }]
      }
    })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(
      await screen.findByText(/1 edit Claude suggested was left out because your profile doesn't support it/)
    ).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
    expect((await repo.meta.get<StoredEdits>('linkedinEdits'))!.edits).toEqual([])
  })
})

describe('Copy', () => {
  it('writes the proposed text to the clipboard, then shows "Copied" for a moment', async () => {
    const { mount } = await setup()
    mount()
    await write()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act_(async () => {
      fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    })
    expect(clipboard.writeText).toHaveBeenCalledWith('Senior Product Manager | Pricing and packaging | SQL')
    expect(within(row('Headline')).getByRole('button', { name: 'Copied: Headline' }).textContent).toBe('Copied')
    await act_(async () => {
      vi.advanceTimersByTime(3000)
    })
    expect(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }).textContent).toBe('Copy')
  })
  it('copies exactly the proposed text of each edit', async () => {
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(1))
    expect(clipboard.writeText.mock.calls[0][0]).toBe(fresh().edits[1].proposed)
  })
  it('says it did not work and shows the text to select when the clipboard refuses', async () => {
    clipboard.writeText.mockRejectedValue(new Error('denied'))
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    expect(await within(row('Headline')).findByText(COPY_FAILED)).toBeTruthy()
    expect(COPY_FAILED).toBe("Copy didn't work. Select the text and copy it yourself.")
    const box = within(row('Headline')).getByRole('textbox', { name: 'Proposed headline text' }) as HTMLTextAreaElement
    expect(box.readOnly).toBe(true)
    expect(box.value).toBe('Senior Product Manager | Pricing and packaging | SQL')
    expect(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }).textContent).toBe('Copy')
  })
  it('says the same when there is no clipboard at all', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    const { mount } = await setup()
    mount()
    await write()
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    expect(await within(row('About')).findByText(COPY_FAILED)).toBeTruthy()
  })
})

describe('when the LinkedIn text changes', () => {
  it('notes that the edits were written for older text, and offers Write again', async () => {
    const { mount, repo } = await setup()
    const first = mount()
    await write()
    first.unmount()
    await repo.meta.put('linkedin', { ...SNAP, about: 'A new About.', takenAt: '2026-11-20T00:00:00.000Z' })
    mount()
    expect(await screen.findByText(CHANGED)).toBeTruthy()
    expect(CHANGED).toBe('Your LinkedIn text has changed since these were written.')
    expect(screen.getByRole('button', { name: 'Write again' })).toBeTruthy()
  })
  it('does not save edits written for a snapshot that changed while Claude was writing', async () => {
    const holder: { repo?: Repo } = {}
    const { mount, repo } = await setup({
      reply: async () => {
        await holder.repo!.meta.put('linkedin', { ...SNAP, about: 'Changed.', takenAt: '2026-11-21T00:00:00.000Z' })
        return fresh()
      }
    })
    holder.repo = repo
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(CHANGED)).toBeTruthy()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Write again' })).toBeTruthy()
  })
  it('checks against the records as they are now, not as they were when Claude was asked', async () => {
    const holder: { repo?: Repo } = {}
    const { mount, repo } = await setup({
      reply: async () => {
        await holder.repo!.setReview('rec_ach_pricing', 'rejected')
        return fresh()
      }
    })
    holder.repo = repo
    mount()
    await write()
    expect((await stored(repo)).edits.map((e) => e.field)).toEqual(['headline']) // about and the position rested on the rejected achievement
    expect(screen.getByText(/2 edits Claude suggested were left out/)).toBeTruthy()
  })
})

describe('edits that stop being supported', () => {
  it('takes the Copy away from an edit whose record was rejected after it was written, and leaves the others', async () => {
    const { mount, repo } = await setup()
    const first = mount()
    await write()
    first.unmount()
    await repo.setReview('rec_ach_pricing', 'rejected')
    mount()
    await screen.findByRole('list', { name: 'LinkedIn edits' })
    expect(within(row('About')).getByText(GONE)).toBeTruthy()
    expect((within(row('About')).getByRole('button', { name: 'Copy: About' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(row('Headline')).queryByText(GONE)).toBeNull()
    expect(
      (within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }) as HTMLButtonElement).disabled
    ).toBe(false)
    fireEvent.click(within(row('About')).getByRole('button', { name: 'Copy: About' }))
    expect(clipboard.writeText).not.toHaveBeenCalled()
  })
})

describe('when something goes wrong', () => {
  it('says why when Claude is not available, saves nothing, and lets the person try again', async () => {
    const { mount, repo } = await setup({ reply: new AiError('unavailable') })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(aiMessage('unavailable'))).toBeTruthy()
    expect(await repo.meta.get('linkedinEdits')).toBeNull()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      false
    )
  })
  it('shows the save banner when the edits do not save, and the button works again', async () => {
    const { mount, repo } = await setup()
    const put = repo.meta.put
    repo.meta.put = async (id, doc) => {
      if (id === 'linkedinEdits') throw new Error('disk full')
      return put(id, doc)
    }
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      false
    )
    expect(screen.queryByRole('list', { name: 'LinkedIn edits' })).toBeNull()
  })
  it('shows a status line while Claude writes, and disables the button', async () => {
    let release: (v: unknown) => void = () => {}
    const { mount } = await setup({
      reply: () =>
        new Promise((r) => {
          release = r
        })
    })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Write edits for my target jobs' }) as HTMLButtonElement).disabled).toBe(
      true
    )
    release(fresh())
    await screen.findByRole('list', { name: 'LinkedIn edits' })
  })
})

describe('nothing is written to LinkedIn', () => {
  it('writing, copying and confirming never read, open or touch a page', async () => {
    const { mount, rt } = await setup()
    const read = vi.spyOn(rt.browser, 'readPage')
    const tree = vi.spyOn(rt.browser, 'readTree')
    mount()
    await write()
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Copy: Headline' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'What this rests on' }))
    fireEvent.click(within(row('Headline')).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(row('Headline')).queryByText('Confirm before using')).toBeNull())
    expect(read).not.toHaveBeenCalled()
    expect(tree).not.toHaveBeenCalled()
    expect(rt.opened).toEqual([])
    expect(screen.queryByRole('link')).toBeNull()
  })
})

async function act_(fn: () => Promise<void>) {
  const { act } = await import('react')
  await act(fn)
}
