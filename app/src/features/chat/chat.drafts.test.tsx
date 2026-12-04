// Drafts, contacts and the way in (docs/specs/chat.md, #165), through the whole app: the job conversation, its Fit
// read card and the cards that follow.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../../App'
import { localDay } from '../../domain/days'
import type { Contact, FitRead, Rec, ReplyId, Target } from '../../model/types'
import { AT, aConversation, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { RECORDS, TARGET } from '../../test/fixtures/fitFixtures'

// Jordan's roles with fixed dates; the growth role and an achievement confirmed, the newest role not yet.
const RECS: Rec[] = [
  ...RECORDS.map((r) =>
    r.id === 'rec_pos_senior' && r.kind === 'position'
      ? { ...r, end: '2026-10' }
      : r.id === 'rec_pos_dash' && r.kind === 'position'
        ? { ...r, start: '2019-01', end: '2022-02' }
        : r
  ),
  {
    id: 'rec_ach_conv',
    kind: 'achievement',
    positionId: 'rec_pos_growth',
    text: 'Raised trial-to-active conversion by 18%',
    numbers: ['18%'],
    prov: { sourceId: 'src_resume', quote: 'q', review: 'confirmed' },
    updatedAt: AT
  }
]
const JOB: Target = { ...TARGET, url: 'https://boards.acme.example.test/jobs/4012', location: 'Remote' }
const FIT: FitRead = {
  id: 'fit_1',
  targetId: TARGET.id,
  createdAt: AT,
  items: [
    { requirementId: 'req_gate', result: 'met', recordIds: [], note: 'n' },
    { requirementId: 'req_years', result: 'met', recordIds: ['rec_pos_senior'], note: 'n' },
    { requirementId: 'req_payments', result: 'transferable', recordIds: ['rec_ach_pricing'], note: 'n' },
    { requirementId: 'req_sql', result: 'met', recordIds: ['rec_skill_sql'], note: 'n' }
  ],
  gaps: ['req_payments'],
  verdict: 'apply-with-referral',
  reason: 'You have the product background, but nothing shows payments software.'
}
const WORK = {
  key: 'work-authorization',
  kind: 'work-authorization' as const,
  asked: 'x',
  answer: 'yes' as const,
  updatedAt: AT
}
const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Acme',
  quote: 'Priya Shah works at Acme',
  addedAt: AT,
  updatedAt: AT
}

let clip: string[] = []
beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
  clip = []
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: (t: string) => (clip.push(t), Promise.resolve()) }
  })
})
afterEach(cleanup)

async function boot(
  o: { data?: StoreData; contacts?: Contact[]; target?: Partial<Target>; hash?: string; welcome?: ReplyId } = {}
) {
  const rt = fakeRuntime({})
  const repo = await seededRepo(rt, {
    records: RECS,
    targets: [{ ...JOB, ...o.target }],
    fitReads: [FIT],
    sources: [{ id: TARGET.sourceId, kind: 'posting', name: 'Acme', text: 't', addedAt: AT }],
    ...o.data
  })
  await repo.setAnswer(WORK)
  await repo.setDirection({ wants: '', limits: '', skipped: true })
  for (const c of o.contacts ?? []) await repo.contacts.put(c)
  // The welcome answer, as Getting started keeps it: the reply the person picked.
  if (o.welcome)
    await repo.chats.save(
      aConversation({
        id: 'conv_start',
        messages: [
          {
            id: 'm_w',
            at: AT,
            from: 'coach',
            coach: 'career',
            blocks: [{ kind: 'replies', options: [o.welcome], picked: o.welcome }]
          }
        ]
      })
    )
  location.hash = o.hash ?? `#/c/new?job=${TARGET.id}`
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('navigation', { name: 'Main' })
  // The conversation loads after the shell; wait for it so tests that type first don't race it on a busy machine.
  await screen.findByRole('textbox', { name: 'Message' })
  return repo
}

const log = () => screen.getByRole('log', { name: 'Conversation' })
const lastCard = (kind: string) => {
  const c = within(log())
    .queryAllByText(kind, { selector: '.ui-card-kind' })
    .map((k) => k.closest('.ui-card') as HTMLElement)
    .at(-1)
  if (!c) throw new Error(`No ${kind} card yet`)
  return c
}
const rules = (card: HTMLElement) =>
  [...within(card).getByRole('list', { name: 'Checks on this draft' }).querySelectorAll('li')].map((li) => [
    li.className,
    li.textContent
  ])
const type = (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Message' })
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}
const paste = (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Message' })
  fireEvent.paste(box, { clipboardData: { getData: () => text } })
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}
const fitButton = async (name: string) => {
  const fit = await waitFor(() => lastCard('Fit read'))
  fireEvent.click(within(fit).getByRole('button', { name }))
}
const WHO = 'Draft message · “who do you know?”'
const REFERRAL = 'Draft message · referral ask'
const SCHOOL = 'Draft message · school or alumni group'

describe('the way in, from the Fit read card', () => {
  it('with no contact: the “who do you know?” note, which uses no facts and copies as it reads', async () => {
    const repo = await boot()
    await fitButton('Draft a “who do you know?” note')
    const note = await waitFor(() => lastCard(WHO))
    expect(within(note).getByRole('heading', { name: 'A note to a few people you know' })).toBeTruthy()
    expect(note.textContent).toContain('I’m looking at a Senior Product Manager, Payments role at Acme.')
    expect(within(note).getByText('first name', { selector: '.ui-fill' })).toBeTruthy()
    expect(rules(note)).toEqual([
      ['ok', 'Names the company and the kind of role'],
      ['ok', 'Asks only for a name'],
      ['ok', 'Uses no facts about your work, so there’s nothing to confirm'],
      ['ok', 'No filler phrases']
    ])
    fireEvent.click(within(note).getByRole('button', { name: 'Copy' }))
    await within(note).findByText('Copied. Paste it wherever you send it.')
    expect(screen.getByTestId('announcer').textContent).toBe('Copied. Paste it wherever you send it.')
    expect(clip[0]).toMatch(/^Hi \[first name\],\n\nI’m looking at/)
    expect(clip[0]).toMatch(/Thanks,\nJordan$/)
    // The draft is its own document, made in this conversation; copying it keeps the day there.
    const conv = (await repo.chats.list()).find((c) => c.topic.kind === 'job')
    await waitFor(async () =>
      expect(await repo.drafts.all()).toMatchObject([
        { kind: 'who', facts: [], copiedOn: localDay(new Date()), madeIn: { id: conv?.id } }
      ])
    )
    const [draft] = await repo.drafts.all()
    await waitFor(async () =>
      expect((await repo.activity.since()).filter((e) => e.kind === 'draft-copied')).toMatchObject([
        { ref: { collection: 'drafts', id: draft.id } }
      ])
    )
  })

  it('“Nobody yet” offers the informational-interview request, which asks about their work, never for a job', async () => {
    await boot()
    await fitButton('Draft a “who do you know?” note')
    fireEvent.click(await within(log()).findByRole('button', { name: 'Nobody yet' }))
    fireEvent.click(await within(log()).findByRole('button', { name: 'Draft an informational-interview request' }))
    const info = await waitFor(() => lastCard('Draft message · informational interview'))
    expect(within(info).getByRole('heading', { name: 'A note to someone at Acme' })).toBeTruthy()
    expect(rules(info)).toContainEqual(['ok', 'Asks about their work or team, never for a job or a referral'])
  })

  it('with a contact saved at the company: the referral ask, to them by name', async () => {
    await boot({ contacts: [PRIYA] })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(fit.textContent).toContain(
      'Ask Priya Shah, the contact you added, about the role at Acme, or for a referral'
    )
    fireEvent.click(within(fit).getByRole('button', { name: 'Draft a referral ask' }))
    const ask = await waitFor(() => lastCard(REFERRAL))
    expect(within(ask).getByRole('heading', { name: 'To Priya Shah at Acme' })).toBeTruthy()
    expect(ask.textContent).toContain('Hi Priya,')
  })

  it('is drafted at once when a contact’s page opens the conversation to draft it', async () => {
    await boot({ contacts: [PRIYA], hash: `#/c/new?job=${TARGET.id}&then=referral` })
    const ask = await waitFor(() => lastCard(REFERRAL))
    expect(within(ask).getByRole('heading', { name: 'To Priya Shah at Acme' })).toBeTruthy()
    await waitFor(() => expect(location.hash).toMatch(/^#\/c\/conv_/))
  })

  it('a contact named on the job on Jobs counts too', async () => {
    await boot({ target: { contact: 'Sam Lee' } })
    await fitButton('Draft a referral ask')
    expect(
      within(await waitFor(() => lastCard(REFERRAL))).getByRole('heading', { name: 'To Sam Lee at Acme' })
    ).toBeTruthy()
  })
})

describe('the school note, for a new graduate or someone new to the country (#308)', () => {
  it('is offered next to the “who do you know?” note, names the company and role, and asks only for a name', async () => {
    const repo = await boot({ welcome: 'mood-new' })
    await fitButton('Draft a “who do you know?” note')
    await waitFor(() => lastCard(WHO))
    fireEvent.click(await within(log()).findByRole('button', { name: 'Draft a note to your school' }))
    const note = await waitFor(() => lastCard(SCHOOL))
    expect(
      within(note).getByRole('heading', { name: 'A note to your school, alumni group or career office' })
    ).toBeTruthy()
    expect(note.textContent).toContain(
      'I’m looking at Senior Product Manager, Payments roles at Acme. Do you know any alumni who work there?'
    )
    expect(rules(note)).toEqual([
      ['ok', 'Names the company and the kind of role'],
      ['ok', 'Asks only for a name'],
      ['ok', 'Uses no facts about your work, so there’s nothing to confirm'],
      ['ok', 'No filler phrases']
    ])
    fireEvent.click(within(note).getByRole('button', { name: 'Copy' }))
    await within(note).findByText('Copied. Paste it wherever you send it.')
    expect(screen.getByTestId('announcer').textContent).toBe('Copied. Paste it wherever you send it.')
    expect(clip[0]).toMatch(/^Hi,\n\nI’m looking at/)
    await waitFor(async () =>
      expect((await repo.drafts.all()).find((d) => d.kind === 'school')).toMatchObject({
        facts: [],
        copiedOn: localDay(new Date())
      })
    )
  })

  it('is not offered to someone with another welcome answer', async () => {
    await boot({ welcome: 'mood-laid-off' })
    await fitButton('Draft a “who do you know?” note')
    await within(log()).findByRole('button', { name: 'Nobody yet' })
    expect(within(log()).queryByRole('button', { name: 'Draft a note to your school' })).toBeNull()
  })
})

describe('contacts come only from the person’s own typed words', () => {
  it('“Someone gave me a name” puts them in the composer; their words become a Contact card that quotes them', async () => {
    const repo = await boot()
    await fitButton('Draft a “who do you know?” note')
    fireEvent.click(await within(log()).findByRole('button', { name: 'Someone gave me a name' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Message' })))
    type('Sam put me in touch with Priya Shah, a platform engineer at Acme.')
    const card = await waitFor(() => lastCard('Contact, from your words'))
    expect(within(card).getByRole('heading', { name: 'Priya Shah · Acme' })).toBeTruthy()
    expect(card.textContent).toContain('“Sam put me in touch with Priya Shah, a platform engineer at Acme.”')
    expect(card.textContent).toContain('Introduced by someone')
    expect(await repo.contacts.all()).toEqual([])

    fireEvent.click(within(card).getByRole('button', { name: 'Add contact' }))
    // Saved, and in the job's own conversation the referral ask follows at once.
    const ask = await waitFor(() => lastCard(REFERRAL))
    const saved = await repo.contacts.all()
    expect(saved).toMatchObject([
      { name: 'Priya Shah', company: 'Acme', role: 'platform engineer', how: 'Introduced by someone' }
    ])
    expect(within(ask).getByRole('heading', { name: 'To Priya Shah at Acme' })).toBeTruthy()
    // The saved card keeps only the contact's id and is drawn live (#428): no card holds a copy of them.
    const cards = async () => {
      const out: unknown[] = []
      for (const h of await repo.chats.list())
        for (const m of (await repo.chats.get(h.id))?.messages ?? [])
          for (const b of m.blocks) if (b.kind === 'card' && b.card.type === 'contact') out.push(b.card)
      return out
    }
    expect(await cards()).toEqual([{ type: 'contact', quote: '', name: '', company: '', contactId: saved[0].id }])
    expect(within(lastCard('Contact')).getByRole('heading', { name: 'Priya Shah · Acme' })).toBeTruthy()

    // Remove takes the contact's log lines and follow-ups with it, and Undo puts them back (#524).
    const id = saved[0].id
    await repo.interactions.put({
      id: 'int_1',
      contactId: id,
      kind: 'call',
      date: '2026-10-02',
      addedAt: AT,
      updatedAt: AT
    })
    await repo.events.put({ id: 'evt_1', name: 'Meetup', kind: 'meetup', followUp: [id], addedAt: AT, updatedAt: AT })
    fireEvent.click(within(lastCard('Contact')).getByRole('button', { name: 'Remove Priya Shah from your contacts' }))
    await waitFor(async () => expect(await repo.interactions.all()).toEqual([]))
    expect((await repo.events.get('evt_1'))?.followUp).toEqual([])
    fireEvent.click(await screen.findByRole('button', { name: /^Undo/ }))
    await waitFor(async () => expect((await repo.interactions.all()).map((i) => i.id)).toEqual(['int_1']))
    expect((await repo.events.get('evt_1'))?.followUp).toEqual([id])
    expect(await repo.contacts.get(id)).toMatchObject({ name: 'Priya Shah' })
  })

  it('the card can be edited before it is added, and dismissed without saving anything', async () => {
    const repo = await boot()
    type('Dev is a recruiter at Globex.')
    let card = await waitFor(() => lastCard('Contact, from your words'))
    fireEvent.click(within(card).getByRole('button', { name: 'Edit Dev' }))
    fireEvent.change(within(card).getByRole('textbox', { name: 'Name' }), { target: { value: 'Dev Patel' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save' }))
    await waitFor(async () =>
      expect(await repo.contacts.all()).toMatchObject([{ name: 'Dev Patel', company: 'Globex' }])
    )
    type('Ana Ruiz works at Initech')
    card = await waitFor(() => lastCard('Contact, from your words'))
    fireEvent.click(within(card).getByRole('button', { name: 'Dismiss' }))
    await within(log()).findByText('Dismissed. Nothing was saved.')
    expect(await repo.contacts.all()).toHaveLength(1)
  })

  it('never from pasted text, and never invented from words that name nobody', async () => {
    const repo = await boot()
    paste('Hi Jordan, Priya Shah works at Acme and can refer you.')
    await within(log()).findByText("I've kept that as material to look at, not as your own words.")
    type('I don’t know anyone at Acme yet.')
    await waitFor(() => expect(within(log()).getAllByText(/these steps work here by hand/).length).toBeGreaterThan(0))
    expect(within(log()).queryAllByText('Contact, from your words', { selector: '.ui-card-kind' })).toHaveLength(0)
    expect(await repo.contacts.all()).toEqual([])
  })
})

describe('a draft leaves the app, so it rests on confirmed facts only', () => {
  it('Copy waits until each “Confirm this first” is settled; confirming updates the fact everywhere', async () => {
    const repo = await boot({ contacts: [PRIYA] })
    await fitButton('Draft a referral ask')
    const ask = await waitFor(() => lastCard(REFERRAL))
    // The newest role and the pricing work aren't confirmed: two sentences wait, and Copy and Edit are off.
    const copy = within(ask).getByRole('button', { name: 'Copy' }) as HTMLButtonElement
    // Off with its reason readable: aria-disabled keeps it in the tab order (#439).
    expect(copy.getAttribute('aria-disabled')).toBe('true')
    expect(copy.getAttribute('aria-describedby')).toBeTruthy()
    expect((within(ask).getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(ask).getAllByText('Confirm this first')).toHaveLength(2)
    expect(rules(ask)).toContainEqual(['waiting', 'Confirmed facts only: 2 sentences wait on you'])
    expect(within(ask).getByText(/^A summary you can forward/).textContent).not.toContain('usage-based')

    fireEvent.click(
      within(ask).getByRole('button', {
        name: 'Confirm the fact: Senior Product Manager, Monetization at Northwind Labs'
      })
    )
    await waitFor(async () => expect((await repo.records.get('rec_pos_senior'))?.prov.review).toBe('confirmed'))
    await waitFor(() => expect(within(lastCard(REFERRAL)).getAllByText('Confirm this first')).toHaveLength(1))
    expect(lastCard(REFERRAL).textContent).toContain('Senior Product Manager, Monetization at Northwind Labs, with')

    fireEvent.click(
      within(lastCard(REFERRAL)).getByRole('button', {
        name: 'Leave out the sentence that rests on Led the migration to usage-based pricing'
      })
    )
    await waitFor(() =>
      expect(within(lastCard(REFERRAL)).getByRole('button', { name: 'Copy' }).getAttribute('aria-disabled')).toBe(
        'false'
      )
    )
    // The fact left out of this draft is still a fact: only the sentence is gone.
    expect((await repo.records.get('rec_ach_pricing'))?.prov.review).toBe('unreviewed')
    expect(rules(lastCard(REFERRAL)).filter(([s]) => s !== 'ok')).toEqual([])
    fireEvent.click(within(lastCard(REFERRAL)).getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(clip).toHaveLength(1))
    expect(clip[0]).toContain('https://boards.acme.example.test/jobs/4012')
    expect(clip[0]).not.toContain('usage-based')
  })

  it('without a clipboard, Copy selects the text and says how to copy it', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    await boot()
    await fitButton('Draft a “who do you know?” note')
    const note = await waitFor(() => lastCard(WHO))
    fireEvent.click(within(note).getByRole('button', { name: 'Copy' }))
    expect(await within(note).findByText('Selected. Press Ctrl+C, or ⌘C on a Mac, to copy it.')).toBeTruthy()
    expect(screen.getByTestId('announcer').textContent).toBe('Selected. Press Ctrl+C, or ⌘C on a Mac, to copy it.')
  })
})

describe('the person’s edit is checked again, and marked as theirs', () => {
  it('shows which rules still hold on the edit, never hiding one that fails, and Undo my edit goes back', async () => {
    const repo = await boot()
    await fitButton('Draft a “who do you know?” note')
    const note = await waitFor(() => lastCard(WHO))
    fireEvent.click(within(note).getByRole('button', { name: 'Edit' }))
    const box = within(note).getByRole('textbox', { name: /^Draft message · “who do you know\?”: / })
    box.textContent =
      'Hi Sam,\n\nI led a team of 40 at Acme. Could you refer me for the Senior Product Manager, Payments role at Acme?\n\nThanks,\nJordan'
    fireEvent.click(within(note).getByRole('button', { name: 'Done' }))
    const edited = await waitFor(() => {
      const c = lastCard(WHO)
      if (!within(c).queryByText('Your edit')) throw new Error('not yet')
      return c
    })
    expect(rules(edited)).toEqual([
      ['ok', 'Names the company and the kind of role'],
      ['waiting', 'Asks for more than a name'],
      ['ok', 'No filler phrases'],
      ['waiting', 'Your edit has a figure that isn’t in the facts this draft rests on']
    ])
    // The edit is kept on the draft's own document, which the card is drawn from.
    await waitFor(async () => expect((await repo.drafts.all())[0].edited).toMatch(/^Hi Sam,/))
    fireEvent.click(within(edited).getByRole('button', { name: 'Undo my edit' }))
    await waitFor(() => expect(within(lastCard(WHO)).queryByText('Your edit')).toBeNull())
    expect(rules(lastCard(WHO)).every(([s]) => s === 'ok')).toBe(true)
    await waitFor(async () => expect((await repo.drafts.all())[0].edited).toBeUndefined())
  })
})

describe('the follow-up', () => {
  const today = localDay(new Date())
  const daysAgo = (n: number) => localDay(new Date(Date.now() - n * 86_400_000))

  it('is the next step once a week has passed since applying, and names the day applied', async () => {
    await boot({ target: { status: 'Applied', statusSince: daysAgo(10) } })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(fit.textContent).toContain("Follow up with Acme if you haven't heard back")
    fireEvent.click(within(fit).getByRole('button', { name: 'Draft a follow-up' }))
    const f = await waitFor(() => lastCard('Draft message · follow-up'))
    // An achievement is on the resume already: the person is asked for a real update since applying (#446).
    expect(f.textContent).not.toContain('raised trial-to-active conversion')
    expect(within(f).getByLabelText('The new thing, in your words')).toBeTruthy()
    expect(
      rules(f)
        .filter(([s]) => s !== 'ok')
        .map(([, t]) => t)
    ).toEqual(['Needs one new, true thing'])
    expect(rules(f)[0][1]).toMatch(/of 80 words$/)
  })

  it('is drafted at once when Today opens the conversation to draft it', async () => {
    await boot({
      target: { status: 'Applied', statusSince: daysAgo(10) },
      hash: `#/c/new?job=${TARGET.id}&then=follow-up`
    })
    const f = await waitFor(() => lastCard('Draft message · follow-up'))
    expect(f.textContent).toContain('I applied for the Senior Product Manager, Payments role at Acme on')
    await waitFor(() => expect(location.hash).toMatch(/^#\/c\/conv_/))
  })

  it('is not the next step before a week has passed', async () => {
    await boot({ target: { status: 'Applied', statusSince: today } })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(within(fit).queryByRole('button', { name: 'Draft a follow-up' })).toBeNull()
  })

  it('asks the day applied when the job doesn’t say, and Copy waits for the answer', async () => {
    await boot({ target: { status: 'Applied' } })
    await fitButton('Draft a follow-up')
    const f = await waitFor(() => lastCard('Draft message · follow-up'))
    expect(within(f).getByRole('button', { name: 'Copy' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(within(f).getByLabelText('The day you applied'), { target: { value: '2026-11-02' } })
    fireEvent.click(within(f).getByRole('button', { name: 'Use this day' }))
    await waitFor(() => expect(lastCard('Draft message · follow-up').textContent).toContain('on 2 November 2026'))
    expect(
      (within(lastCard('Draft message · follow-up')).getByRole('button', { name: 'Copy' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })
})

describe('things a reader may ask about', () => {
  it('are found by code from the dates; the explanation is the person’s own words, saved with the conversation', async () => {
    const repo = await boot()
    type('Are there red flags in my dates?')
    const card = await waitFor(() => lastCard('Things a reader may ask about'))
    // Dashboards ended Feb 2022 and Growth started Mar 2023: a gap of 12 months.
    expect(card.textContent).toContain(
      'A break of 12 months between Product Manager, Dashboards at Acme Analytics and Product Manager, Growth at Northwind Labs.'
    )
    fireEvent.click(within(card).getByRole('button', { name: /^Explain it in my own words: A break of 12 months/ }))
    fireEvent.change(within(card).getByRole('textbox', { name: 'Your explanation, in your own words' }), {
      target: { value: 'I cared for a parent that year.' }
    })
    fireEvent.click(within(card).getByRole('button', { name: 'Save' }))
    await within(log()).findByText('In your words: I cared for a parent that year.')
    const conv = (await repo.chats.list()).find((c) => c.topic.kind === 'job')
    const stored = await repo.chats.get(conv!.id)
    expect(JSON.stringify(stored)).toContain('I cared for a parent that year.')
    fireEvent.click(
      within(lastCard('Things a reader may ask about')).getByRole('button', { name: /^Add a career break/ })
    )
    await waitFor(() => expect(location.hash).toBe('#/profile?break'))
    // Profile opens with the career-break form, labelled "Personal reasons" until the person picks another.
    const breaks = await screen.findByRole('region', { name: 'Career breaks' })
    expect(within(breaks).getByRole('form', { name: 'Career break' })).toBeTruthy()
    expect((within(breaks).getByLabelText('Label') as HTMLSelectElement).value).toBe('Personal reasons')
  })

  it('a gap the person recorded as a career break is a quiet row: its label and dates, never its reason', async () => {
    await boot({
      data: {
        careerBreaks: [
          {
            id: 'brk_1',
            start: '2022-03',
            end: '2023-02',
            label: 'caring',
            reason: 'My father’s surgery',
            addedAt: AT,
            updatedAt: AT
          }
        ]
      }
    })
    type('Are there red flags in my dates?')
    const card = await waitFor(() => lastCard('Things a reader may ask about'))
    expect(card.textContent).toContain('A career break (Caring for someone), Mar 2022 to Feb 2023.')
    expect(card.textContent).toContain('Career break')
    expect(card.textContent).not.toContain('A break of 12 months')
    expect(card.textContent).not.toContain('surgery')
    expect(within(card).queryByRole('button', { name: /^Add a career break/ })).toBeNull()
    expect(within(card).queryByRole('button', { name: /^Explain it in my own words: A career break/ })).toBeNull()
  })

  it('a draft built for someone whose break has a private note never holds it (#300)', async () => {
    const reason = 'My father’s surgery'
    await boot({
      contacts: [PRIYA],
      data: {
        careerBreaks: [
          { id: 'brk_1', start: '2022-03', end: '2023-02', label: 'caring', reason, addedAt: AT, updatedAt: AT }
        ]
      }
    })
    await fitButton('Draft a referral ask')
    const note = await waitFor(() => lastCard(REFERRAL))
    expect(note.textContent).toContain('Priya')
    expect(note.textContent).not.toContain(reason)
    expect(note.textContent).not.toContain('Caring for someone')
  })
})
