import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import readResumeJordan from '../../../fixtures/ai/readResume.jordan.json'
import { AiError } from '../../runtime/types'
import { jobVerdict, openQuestions } from '../../domain/dealBreakers'
import { aConversation, aFirstWeek, aRecord, aSource, aTarget } from '../../test/builders'
import { TARGET } from '../../test/fixtures/fitFixtures'
import { chatLog as log, openChat } from '../../test/screens/chat'
import {
  ADD_CLEARANCE_HOW,
  BRIDGE_OFFER_INTRO,
  CLEARANCE_OFFER,
  FIRST_WEEK,
  WORK_QUESTIONS_INTRO,
  CONFIRM_LATER,
  BY_CAREEROS,
  CRISIS_REPLY,
  WELLBEING_CARRY_ON,
  DIRECTION_INTRO,
  GOT_A_JOB,
  HOW_ARE_YOU,
  PRIVACY_LINE,
  START_HELLO,
  UPLOAD_WARNING,
  UPLOAD_WARNING_MILITARY,
  JUST_ASK,
  MOOD_ACK,
  NOT_YET,
  PASTE_A_JOB,
  PLAN_INTRO,
  RESUME_OFFER,
  ROLES_INTRO,
  ROLES_REASSURE_OWN,
  SAMPLE_WHILE,
  WELLBEING_DISMISSED
} from './copy'
import { START_ID } from './engine'

const resume = readFileSync(join(__dirname, '../../../fixtures/jordan/resume.txt'), 'utf8')
const ai = () => ({ readResume: JSON.parse(JSON.stringify(readResumeJordan)) })

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/start'
})

const start = (o: Parameters<typeof openChat>[0] = {}) => openChat({ start: true, ai: ai(), ...o })
// Reply groups are named after the question they answer, so the helper takes the newest group on the page.
const replies = () =>
  screen
    .getAllByRole('group')
    .filter((g) => g.classList.contains('ui-replies'))
    .at(-1)!
const pick = (name: string) => fireEvent.click(within(replies()).getByRole('button', { name }))
const attach = (text = resume, name = 'resume.txt') =>
  fireEvent.change(screen.getByLabelText('Resume file'), {
    target: { files: [new File([text], name, { type: 'text/plain' })] }
  })
const factsCard = async () => {
  const kicker = await screen.findByText('Facts found', {}, { timeout: 3000 })
  // A message that shows what Claude read says so in its footer.
  expect(kicker.closest('.ui-coach-msg')!.querySelector('.ui-msg-source')!.textContent).toBe(
    'Claude wrote this, and CareerOS checked it against your facts'
  )
  return kicker.closest('.ui-card') as HTMLElement
}
/** The welcome buttons, in order (PRD 6.2), and the reply each one is. */
const WELCOME = [
  ['Laid off or made redundant', 'mood-laid-off'],
  ['Still working and looking', 'mood-working'],
  ['Changing fields', 'mood-changing'],
  ['Coming back after a break', 'mood-returning'],
  ['Leaving the military', 'mood-military'],
  ['New graduate, or new to the country', 'mood-new'],
  ['Something else', 'mood-other'],
  ['It’s been hard', 'mood-hard']
] as const
/** Text that starts with the first words of `t`, for a sentence that shares its line with another. */
const starts = (t: string) => new RegExp(t.slice(0, 25).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
const announcer = () => screen.getByTestId('announcer')

describe('Getting started: how are you', () => {
  it('opens with a short hello, the privacy line and the welcome buttons, none picked, before anything is saved', async () => {
    const { repo } = await start()
    expect(screen.getByRole('heading', { level: 1, name: 'Getting started' })).toBeTruthy()
    expect(within(log()).getByText(HOW_ARE_YOU)).toBeTruthy()
    expect(within(log()).getByText(PRIVACY_LINE)).toBeTruthy()
    expect(within(log()).getByText(START_HELLO)).toBeTruthy()
    const buttons = within(replies()).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(WELCOME.map(([label]) => label))
    expect(buttons.every((b) => b.getAttribute('aria-pressed') !== 'true')).toBe(true)
    // No default: none is drawn as the first choice.
    expect(buttons.some((b) => b.classList.contains('primary'))).toBe(false)
    // Every coach message says who wrote it: these words are CareerOS's own, filled in from the person's facts.
    expect(within(log()).getAllByText('Written by CareerOS from your facts').length).toBeGreaterThan(0)
    // No starter prompts: the welcome's replies are the way in.
    expect(screen.queryByRole('group', { name: 'Suggestions' })).toBeNull()
    expect(await repo.chats.list()).toEqual([])
  })

  it.each(WELCOME)(
    '"%s" is acknowledged, then follows its own route, never asking where (PRD 6.2, #505)',
    async (label, id) => {
      const { repo } = await start()
      pick(label)
      expect(await within(log()).findByText(starts(MOOD_ACK[id]))).toBeTruthy()
      expect(within(log()).queryByText(/Where are you searching/)).toBeNull()
      if (id === 'mood-laid-off') {
        // A layoff gets the First-week plan next, with "Add my resume" as one of its steps; no verdict comes first.
        const plan = (await screen.findByText('First-week plan', { selector: '.ui-card-kind' })).closest('.ui-card')!
        expect(within(plan as HTMLElement).getByRole('button', { name: 'Add my resume' })).toBeTruthy()
      } else {
        expect(await within(log()).findByText(starts(RESUME_OFFER))).toBeTruthy()
        expect(
          within(log()).getByText(id === 'mood-military' ? starts(UPLOAD_WARNING_MILITARY) : starts(UPLOAD_WARNING))
        ).toBeTruthy()
        expect(
          within(replies())
            .getAllByRole('button')
            .map((b) => b.textContent)
        ).toEqual(['Add my resume', 'See a sample first', 'Just ask a question'])
      }
      expect(within(log()).queryByText(/limited outside the US/)).toBeNull()
      expect(within(log()).getByText(/only postings in English/)).toBeTruthy()
      // Saved under its one id, with the pick locked, and the address names it.
      const conv = await repo.chats.get(START_ID)
      expect(conv?.title).toBe('Getting started')
      expect(conv?.messages[0].blocks).toContainEqual(expect.objectContaining({ kind: 'replies', picked: id }))
      expect(location.hash).toBe(`#/c/${START_ID}`)
    }
  )

  it.each([
    ['Coming back after a break', /add it as a career break/, 'Add a career break'],
    ['New graduate, or new to the country', /add it in Profile with its status/, 'Open Profile'],
    ['Leaving the military', null, null]
  ] as const)('after the first read, "%s" gets its own next step', async (label, line, button) => {
    await start()
    pick(label)
    await within(log()).findByText(starts(RESUME_OFFER))
    attach()
    await factsCard()
    if (line) {
      expect(await within(log()).findByText(line, {}, { timeout: 3000 })).toBeTruthy()
      expect(within(replies()).getByRole('button', { name: button! })).toBeTruthy()
    } else
      expect(await screen.findByRole('group', { name: 'Roles your facts point to' }, { timeout: 3000 })).toBeTruthy()
  })

  it('the log announces Facts found by its heading, not every fact in it (#423)', async () => {
    await start()
    pick('Something else')
    await within(log()).findByText(starts(RESUME_OFFER))
    attach()
    const card = await factsCard()
    const quiet = card.querySelector('.chat-facts-body')!
    expect(quiet.getAttribute('aria-live')).toBe('off')
    // The heading, with the count, is outside the quiet part; every fact and its buttons are inside it.
    expect(quiet.contains(card.querySelector('.ui-card-title'))).toBe(false)
    expect(quiet.querySelectorAll('button').length).toBeGreaterThan(0)
    expect(card.querySelectorAll('.chat-facts-group').length).toBe(quiet.querySelectorAll('.chat-facts-group').length)
  })

  it('opens the saved conversation when there is one, at its own address', async () => {
    const conv = aConversation({ id: START_ID, title: 'Getting started' })
    conv.messages.push({
      id: 'm1',
      at: conv.createdAt,
      from: 'coach',
      coach: 'career',
      blocks: [{ kind: 'sentences', items: [{ text: 'Saved before.', facts: [] }], leftOut: [], checkedAgainst: [] }]
    })
    await start({ data: { conversations: [conv] } })
    expect(await within(log()).findByText('Saved before.')).toBeTruthy()
    await waitFor(() => expect(location.hash).toBe(`#/c/${START_ID}`))
  })
})

describe('Getting started: what follows the first read on each route (#292)', () => {
  const firstRead = async (label: string) => {
    const v = await start()
    pick(label)
    await within(log()).findByText(starts(RESUME_OFFER))
    attach()
    await factsCard()
    return v
  }

  it('leaving the military: after Roles that fit, a clearance is offered and saved as a credential in the person’s words', async () => {
    const { repo } = await firstRead('Leaving the military')
    const roles = await screen.findByRole('group', { name: 'Roles your facts point to' }, { timeout: 3000 })
    const offer = await within(log()).findByText(CLEARANCE_OFFER, {}, { timeout: 3000 })
    expect(roles.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(log()).getByRole('button', { name: 'Add a clearance' }))
    expect(await within(log()).findByText(ADD_CLEARANCE_HOW)).toBeTruthy()
    const form = await within(log()).findByRole('form', { name: 'The credential' })
    // The form starts at a clearance; the name is the person's own.
    expect((within(form).getByLabelText('Type') as HTMLSelectElement).value).toBe('Clearance')
    fireEvent.change(within(form).getByLabelText('Name, exactly as written'), { target: { value: 'TS/SCI' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save credential' }))
    await waitFor(async () =>
      expect((await repo.records.all()).find((r) => r.kind === 'credential' && r.name === 'TS/SCI')).toMatchObject({
        name: 'TS/SCI',
        type: 'clearance',
        prov: { quote: 'TS/SCI' }
      })
    )
  })

  it('new graduate or new to the country: work authorisation and sponsorship are asked once, and a fit read doesn’t ask again', async () => {
    const { repo } = await firstRead('New graduate, or new to the country')
    expect(await within(log()).findByText(/add it in Profile with its status/, {}, { timeout: 3000 })).toBeTruthy()
    expect(await within(log()).findByText(WORK_QUESTIONS_INTRO, {}, { timeout: 3000 })).toBeTruthy()
    const cards = within(log())
      .getAllByText('Work permits', { selector: '.ui-card-kind' })
      .map((k) => k.closest('.ui-card') as HTMLElement)
    expect(cards).toHaveLength(1)
    const card = cards[0]
    // The work question is about the US (#505).
    const work = 'Are you authorized to work in the US?'
    const sponsor = 'Will you need them to sponsor you?'
    expect(
      within(card)
        .getAllByRole('group')
        .filter((g) => g.classList.contains('chat-question'))
        .map((g) => g.getAttribute('aria-label'))
    ).toEqual([work, sponsor])
    fireEvent.click(within(card).getByRole('button', { name: `No: ${work}` }))
    expect(await within(card).findByText('You said: No.')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: `Yes: ${sponsor}` }))
    await waitFor(async () =>
      expect((await repo.answers()).map((a) => [a.key, a.kind, a.answer]).sort()).toEqual([
        ['sponsorship', 'sponsorship', 'yes'],
        ['work-authorization', 'work-authorization', 'no']
      ])
    )
    // Answered once: the card shows both answers, and nothing asks them again in this conversation.
    expect(within(card).getAllByRole('button', { name: /^Change your answer/ })).toHaveLength(2)
    expect(within(log()).getAllByText('Work permits', { selector: '.ui-card-kind' })).toHaveLength(1)
    // A later fit read uses them: the job's work and sponsorship deal-breakers aren't open questions.
    const v = jobVerdict(TARGET, null, [], await repo.answers(), null, new Date())
    expect(v.dealBreakers.map((d) => d.check)).toEqual(expect.arrayContaining(['work', 'sponsor']))
    expect(openQuestions(v).map((d) => d.check)).not.toContain('work')
    expect(openQuestions(v).map((d) => d.check)).not.toContain('sponsor')
  })

  // #296: changing fields, leaving the military and coming back after a break get the Bridge offer after the read.
  const OFFER = 'Roles you could describe in your own words'
  it.each(WELCOME.filter(([, id]) => id !== 'mood-laid-off'))(
    '"%s": the Bridge offer comes straight after Facts found on its own three routes only',
    async (label, id) => {
      await firstRead(label)
      expect(await within(log()).findByText(GOT_A_JOB, {}, { timeout: 3000 })).toBeTruthy()
      const offer = screen.queryByRole('group', { name: OFFER })
      if (!['mood-changing', 'mood-military', 'mood-returning'].includes(id)) {
        expect(offer).toBeNull()
        expect(within(log()).queryByText(BRIDGE_OFFER_INTRO)).toBeNull()
        return
      }
      expect(within(log()).getByText(BRIDGE_OFFER_INTRO)).toBeTruthy()
      // Up to three of the source's roles, newest first, each with "Say this in <field> words?".
      const rows = within(offer!).getAllByRole('listitem')
      expect(rows).toHaveLength(3)
      expect(rows[0].textContent).toMatch(/^Senior Product Manager, Monetization at Northwind Labs/)
      expect(within(offer!).getAllByText('Say this in your new field’s words?')).toHaveLength(3)
      // The offer comes before the rest of the route, which follows.
      const facts = screen.getByText('Facts found', { selector: '.ui-card-kind' })
      expect(facts.compareDocumentPosition(offer!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const next = within(log()).getByText(DIRECTION_INTRO)
      // Changing fields asks "what are you moving into?" first, so the Bridge's words are the new field's (#468).
      if (id === 'mood-changing')
        expect(next.compareDocumentPosition(offer!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      else expect(offer!.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Not now folds it to one line.
      fireEvent.click(within(offer!).getByRole('button', { name: 'Not now' }))
      expect(await within(log()).findByText(/^Not now\. You can describe any fact/)).toBeTruthy()
      expect(screen.queryByRole('group', { name: OFFER })).toBeNull()
    }
  )

  it('a role’s button adds a Your words card for that role, with no gap', async () => {
    await firstRead('Changing fields')
    const offer = await screen.findByRole('group', { name: OFFER }, { timeout: 3000 })
    fireEvent.click(
      within(offer).getByRole('button', {
        name: 'Say Senior Product Manager, Monetization at Northwind Labs in your new field’s words'
      })
    )
    const card = await within(log()).findByRole('group', { name: 'This role in your words' })
    expect(within(card).getAllByText(/Senior Product Manager, Monetization at Northwind Labs/).length).toBeGreaterThan(
      0
    )
    expect(within(card).getByRole('textbox', { name: 'In your words' })).toBeTruthy()
  })

  // #299: Roles that fit on every route for anyone with no direction yet, just before the questions card.
  const ROLES = 'Roles your facts point to'
  const QUESTIONS = 'What you want next'
  it.each(WELCOME.filter(([, id]) => id !== 'mood-laid-off'))(
    '"%s": Roles that fit comes before the questions when no direction is saved',
    async (label, id) => {
      await firstRead(label)
      const roles = await screen.findByRole('group', { name: ROLES }, { timeout: 3000 })
      const questions = await screen.findByRole('group', { name: QUESTIONS }, { timeout: 3000 })
      expect(roles.compareDocumentPosition(questions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(within(roles).getAllByRole('button', { name: /^Aim for / }).length).toBeGreaterThan(0)
      // After the Bridge offer, where that is offered; before it when changing fields (#468).
      const offer = screen.queryByRole('group', { name: OFFER })
      if (offer && id === 'mood-changing')
        expect(roles.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      else if (offer) expect(offer.compareDocumentPosition(roles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  )

  it.each([
    ['saved', { wants: 'Product lead', limits: '', skipped: false }],
    ['skipped', { wants: '', limits: '', skipped: true }]
  ] as const)('with a direction already %s, no route offers Roles that fit', async (_, direction) => {
    await start({ data: { meta: { direction } } })
    pick('Changing fields')
    await within(log()).findByText(starts(RESUME_OFFER))
    attach()
    await factsCard()
    expect(await within(log()).findByText(GOT_A_JOB, {}, { timeout: 3000 })).toBeTruthy()
    expect(screen.queryByRole('group', { name: ROLES })).toBeNull()
    expect(within(log()).queryByText(ROLES_INTRO)).toBeNull()
  })

  it('a product manager’s own titles are offered when the word map has none, each citing its role', async () => {
    await firstRead('Something else')
    const roles = await screen.findByRole('group', { name: ROLES }, { timeout: 3000 })
    expect(within(roles).getByText(ROLES_REASSURE_OWN)).toBeTruthy()
    expect(within(roles).getByRole('button', { name: 'Aim for Senior Product Manager, Monetization' })).toBeTruthy()
  })

  it('still working and looking: nothing on the route suggests telling the current employer', async () => {
    await firstRead('Still working and looking')
    expect(await within(log()).findByText(GOT_A_JOB, {}, { timeout: 3000 })).toBeTruthy()
    const words = log().textContent ?? ''
    expect(words).not.toMatch(/\b(?:tell|inform|let|notify|talk to|speak to)\b[^.]*\b(?:employer|boss|manager|work)\b/i)
    expect(words).not.toMatch(/\bhand in (?:your )?notice\b|\bresign\b/i)
  })
})

describe('Getting started: the ways to begin', () => {
  it('See a sample first keeps the way back, sends nothing to Claude, and opens the sample', async () => {
    const { rt } = await start()
    pick('Something else')
    await within(log()).findByText(RESUME_OFFER)
    pick('See a sample first')
    expect(await within(log()).findByText(SAMPLE_WHILE)).toBeTruthy()
    await waitFor(() => expect(location.hash).toBe('#/sample'))
    expect(
      within(replies())
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Add my resume', 'Just ask a question'])
    expect((rt as unknown as { calls?: unknown[] }).calls ?? []).toEqual([])
  })

  it('Just ask a question puts the person in the composer, and the honest reply answers', async () => {
    const { box } = await start()
    pick('Changing fields')
    await within(log()).findByText(RESUME_OFFER)
    pick('Just ask a question')
    expect(await within(log()).findByText(JUST_ASK)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(box()))
    fireEvent.change(box(), { target: { value: 'What should I wear on the first day?' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(await within(log()).findByText(NOT_YET)).toBeTruthy()
  })

  it('Add my resume reads a file through the resume path, then a layoff gets the plan and the questions', async () => {
    const { repo } = await start()
    pick('Laid off or made redundant')
    await screen.findByRole('list', { name: 'First-week plan' })
    // The plan's first step is the resume; it says how to add it.
    fireEvent.click(screen.getByRole('button', { name: 'Add my resume' }))
    await within(log()).findByText(/Choose your resume file/)
    attach()
    const card = await factsCard()
    expect(within(log()).getByText(CONFIRM_LATER)).toBeTruthy()
    const n = (await repo.records.all()).length
    expect(n).toBe(readResumeJordan.records.length)
    // The person's name and contact line are kept on Profile, not offered here as a fact (#432); the card says
    // confirming can wait.
    expect(
      within(card).getByRole('heading', { level: 3, name: `${n - 1} facts, ${n - 1} waiting for you` })
    ).toBeTruthy()
    expect(within(card).getByText('You don’t have to do these now.')).toBeTruthy()
    expect(within(card).queryByText(/jordan\.rivera@example\.com/)).toBeNull()
    expect(within(log()).getByText(PLAN_INTRO)).toBeTruthy()
    expect(screen.getByRole('list', { name: 'First-week plan' })).toBeTruthy()
    expect(within(log()).getByText(DIRECTION_INTRO)).toBeTruthy()
    // The plan came before the resume, so it isn't shown a second time.
    expect(screen.getAllByRole('list', { name: 'First-week plan' })).toHaveLength(1)
    expect(await within(log()).findByText(GOT_A_JOB)).toBeTruthy()
    // Roles that fit comes after the plan and before the questions (#299).
    const roles = await screen.findByRole('group', { name: 'Roles your facts point to' })
    const plan = screen.getByRole('list', { name: 'First-week plan' })
    expect(plan.compareDocumentPosition(roles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const questions = screen.getByRole('group', { name: 'What you want next' })
    expect(roles.compareDocumentPosition(questions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A layoff gets no Bridge offer (#296).
    expect(screen.queryByRole('group', { name: 'Roles you could describe in your own words' })).toBeNull()
  })

  it('a file dropped on the conversation is read the same way', async () => {
    await start()
    pick('Still working and looking')
    await within(log()).findByText(RESUME_OFFER)
    const file = new File([resume], 'resume.txt', { type: 'text/plain' })
    fireEvent.drop(document.querySelector('.chat')!, { dataTransfer: { files: [file], types: ['Files'] } })
    await factsCard()
    // Everyone else is asked for a job instead of the plan.
    expect(within(log()).getByText(GOT_A_JOB)).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'First-week plan' })).toBeNull()
  })

  it('pasted resume text is read only when asked, and the facts follow', async () => {
    const { box } = await start()
    pick('Something else')
    await within(log()).findByText(RESUME_OFFER)
    fireEvent.paste(box(), { clipboardData: { getData: () => resume } })
    fireEvent.change(box(), { target: { value: resume } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    fireEvent.click(await screen.findByRole('button', { name: 'Add this to my profile' }))
    await factsCard()
    expect(within(log()).getByText(GOT_A_JOB)).toBeTruthy()
  })

  it('a read Claude cannot do says so in the conversation and points to Profile', async () => {
    await start({ ai: { readResume: new AiError('unavailable') } })
    pick('Something else')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    expect(await within(log()).findByText(/You can add facts by hand on Profile/, {}, { timeout: 3000 })).toBeTruthy()
    expect(within(replies()).getByRole('button', { name: 'Open Profile' })).toBeTruthy()
    expect(screen.queryByText('Facts found')).toBeNull()
  })

  it('says each step once, through the shared announcer outside the log, and a finished read once, in the log (#439)', async () => {
    await start()
    pick('Something else')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    expect(await within(log()).findByText('Reading resume.txt…')).toBeTruthy()
    // The step is said by the announcer; the line in the log is not a live region of its own.
    expect(announcer().textContent).toBe('Reading resume.txt…')
    expect(within(log()).queryAllByRole('status')).toHaveLength(0)
    await factsCard()
    expect(announcer().textContent).not.toContain(CONFIRM_LATER)
    // The log says what was found, once.
    expect(within(log()).getAllByText(CONFIRM_LATER)).toHaveLength(1)
  })
})

describe('Facts found', () => {
  const read = async () => {
    const v = await start()
    pick('Something else')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    return { ...v, card: await factsCard() }
  }

  it('groups the facts by role, newest first, each with its quote', async () => {
    const { card } = await read()
    const groups = within(card)
      .getAllByRole('heading', { level: 4 })
      .map((h) => h.textContent)
    expect(groups[0]).toMatch(/^Senior Product Manager, Monetization · Northwind Labs/)
    expect(groups.at(-1)).toMatch(/^More from resume\.txt/)
    expect(within(card).getAllByText(/^“/).length).toBeGreaterThan(0)
  })

  it('a quote that says just what its label says is hidden from screen readers, so it is read once (#432)', async () => {
    const { card } = await read()
    const q = within(card).getByText('“SQL”')
    expect(q.getAttribute('aria-hidden')).toBe('true')
    // A role's quote says more than its label, so it is read.
    const role = within(card).getByText('“Product Manager, Growth | March 2023 - December 2024”')
    expect(role.getAttribute('aria-hidden')).toBeNull()
  })

  it('a role listed under its employer quotes only its own lines, with the employer apart (#433)', async () => {
    const { card } = await read()
    const growth = within(card).getByText('“Product Manager, Growth | March 2023 - December 2024”')
    const box = growth.closest('.chat-quote-role') as HTMLElement
    expect(within(box).getByText('From your resume:')).toBeTruthy()
    expect(within(box).getByText('Listed under “Northwind Labs, Austin, TX”')).toBeTruthy()
    // None of the Monetization role's bullets are in it.
    expect(box.textContent).not.toMatch(/usage-based pricing|Monetization/)
  })

  it('on a phone, each group starts folded behind "Show the N facts", a short summary first (#432)', async () => {
    const before = window.matchMedia
    window.matchMedia = ((q: string) =>
      ({ matches: q.includes('max-width'), media: q }) as MediaQueryList) as typeof window.matchMedia
    try {
      const { card } = await read()
      const folds = card.querySelectorAll('details.chat-details')
      expect(folds.length).toBeGreaterThan(0)
      expect([...folds].every((d) => !(d as HTMLDetailsElement).open)).toBe(true)
      expect(within(card).getAllByText(/^Show the \d+ facts$|^Show the fact$/).length).toBe(folds.length)
    } finally {
      window.matchMedia = before
    }
  })

  it('Confirm confirms one fact and every chip follows; Edit opens it in Details', async () => {
    const { repo, card, opened } = await read()
    const role = (await repo.records.all()).find((r) => r.kind === 'position' && r.title.includes('Monetization'))!
    fireEvent.click(
      within(card).getByRole('button', { name: 'Confirm Senior Product Manager, Monetization at Northwind Labs' })
    )
    await waitFor(async () => expect((await repo.records.get(role.id))?.prov.review).toBe('confirmed'))
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Edit'))
    fireEvent.click(
      within(card).getByRole('button', {
        name: 'Edit Senior Product Manager, Monetization at Northwind Labs in Details'
      })
    )
    expect(opened).toContainEqual({ kind: 'fact', id: role.id })
  })

  it('confirming in the conversation offers Undo, which puts the fact back to need the person’s OK', async () => {
    const { repo, card } = await read()
    const role = (await repo.records.all()).find((r) => r.kind === 'position' && r.title.includes('Monetization'))!
    fireEvent.click(
      within(card).getByRole('button', { name: 'Confirm Senior Product Manager, Monetization at Northwind Labs' })
    )
    expect(await screen.findByText(/You can change this later on Profile\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await repo.records.get(role.id))?.prov.review).toBe('unreviewed'))
  })

  it('Reject collapses the fact into "Rejected (1) · Undo", and Undo brings it back unconfirmed', async () => {
    const { repo, card } = await read()
    const skill = (await repo.records.all()).find((r) => r.kind === 'skill')!
    const name = skill.kind === 'skill' ? skill.name : ''
    fireEvent.click(within(card).getByRole('button', { name: `Reject ${name}` }))
    expect(await within(card).findByText(/Rejected \(1\)/)).toBeTruthy()
    expect(within(card).queryByRole('button', { name: `Reject ${name}` })).toBeNull()
    expect((await repo.records.get(skill.id))?.prov.review).toBe('rejected')
    const undo = within(card).getByRole('button', { name: /^Undo: bring back the rejected fact in / })
    await waitFor(() => expect(document.activeElement).toBe(undo))
    fireEvent.click(undo)
    await waitFor(async () => expect((await repo.records.get(skill.id))?.prov.review).toBe('unreviewed'))
    expect(await within(card).findByRole('button', { name: `Reject ${name}` })).toBeTruthy()
  })

  it('Confirm group confirms the facts in the source’s own words, and leaves a reworded one to confirm alone', async () => {
    const { repo, card } = await read()
    const group = within(card).getAllByRole('region')[0]
    const title = within(group)
      .getByRole('heading', { level: 4 })
      .textContent!.replace(/ · \d+$/, '')
    const ids = within(group)
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(ids.length).toBeGreaterThan(0)
    fireEvent.click(within(group).getByRole('button', { name: `Confirm group: ${title}` }))
    await waitFor(() => expect(within(group).queryByRole('button', { name: `Confirm group: ${title}` })).toBeNull())
    const records = await repo.records.all()
    const role = records.find((r) => r.kind === 'position' && r.title.includes('Monetization'))!
    const inGroup = records.filter((r) => r.id === role.id || (r.kind === 'achievement' && r.positionId === role.id))
    for (const r of inGroup) expect(r.prov.review).toBe(r.prov.changed ? 'unreviewed' : 'confirmed')
  })

  it('reads the live records: a fact confirmed elsewhere shows confirmed here', async () => {
    const records = [
      aRecord('skill', { id: 'rec_sql', name: 'SQL', review: 'unreviewed', prov: { sourceId: 'src_r' } })
    ]
    const conv = aConversation({ id: 'conv_f' })
    conv.messages.push({
      id: 'm1',
      at: conv.createdAt,
      from: 'coach',
      coach: 'career',
      blocks: [{ kind: 'card', card: { type: 'facts', sourceId: 'src_r' } }]
    })
    const { repo, remount } = await openChat({
      id: 'conv_f',
      data: { records, sources: [aSource({ id: 'src_r', name: 'cv.pdf' })], conversations: [conv] }
    })
    expect(await screen.findByRole('heading', { level: 3, name: '1 fact, 1 waiting for you' })).toBeTruthy()
    await repo.setReview('rec_sql', 'confirmed')
    remount()
    expect(await screen.findByRole('heading', { level: 3, name: '1 fact, all confirmed' })).toBeTruthy()
  })
})

describe('Facts found: reworded facts and credentials (#208)', () => {
  it('lists a reworded fact first, marked, as a word diff, out of Confirm group; credentials are their own group', async () => {
    const records = [
      aRecord('skill', { id: 'rec_sql', name: 'SQL', review: 'unreviewed', prov: { sourceId: 'src_r' } }),
      aRecord('skill', {
        id: 'rec_lead',
        name: 'Team leadership',
        review: 'unreviewed',
        prov: { sourceId: 'src_r', quote: 'Led the team', changed: true }
      }),
      aRecord('credential', {
        id: 'rec_rn',
        name: 'RN',
        review: 'unreviewed',
        prov: { sourceId: 'src_r', quote: 'RN' }
      })
    ]
    const conv = aConversation({ id: 'conv_f' })
    conv.messages.push({
      id: 'm1',
      at: conv.createdAt,
      from: 'coach',
      coach: 'career',
      blocks: [{ kind: 'card', card: { type: 'facts', sourceId: 'src_r' } }]
    })
    await openChat({
      id: 'conv_f',
      data: { records, sources: [aSource({ id: 'src_r', name: 'cv.pdf' })], conversations: [conv] }
    })
    const creds = await screen.findByRole('region', { name: 'Licences, certifications and clearances' })
    expect(within(creds).getByText('RN')).toBeTruthy()
    const rest = screen.getByRole('region', { name: /^From cv\.pdf|^More from cv\.pdf/ })
    const rows = within(rest).getAllByRole('listitem')
    expect(rows[0].textContent).toContain('Team leadership')
    expect(within(rows[0]).getByText('Reworded')).toBeTruthy()
    expect(rows[0].querySelector('ins, del')).toBeTruthy()
    expect(rows[0].textContent).toContain('[removed: ')
    // Confirm group leaves the reworded fact to confirm on its own.
    fireEvent.click(within(rest).getByRole('button', { name: /^Confirm group/ }))
    await waitFor(() => expect(within(rows[0]).getByText('Reworded')).toBeTruthy())
    expect(within(rows[1]).queryByRole('button', { name: /^Confirm SQL/ })).toBeNull()
  })
})

describe('the First-week plan', () => {
  async function plan() {
    const v = await start()
    pick('Laid off or made redundant')
    await screen.findByRole('list', { name: 'First-week plan' })
    attach()
    await factsCard()
    return { ...v, list: screen.getByRole('list', { name: 'First-week plan' }) }
  }

  it('is the fixed checklist, naming the most recent employer from its record, with the fact chip', async () => {
    const { list } = await plan()
    const boxes = within(list).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.labels?.[0].textContent)).toEqual([
      'Add your resume when you’re ready, so the next steps use your own facts.Your resume is in your profile.',
      'Tell two or three people you trust what happened.',
      "Look at one job you're curious about.",
      'Write down your last day, the dates your pay and health cover end, and any date by which to sign a severance agreement.',
      // The US money line (#294, #505).
      'If money is a worry, look up unemployment insurance in your state. Each state runs its own and says who can claim. If your health cover ends, ask HR about COBRA.',
      "Note three pieces of work at Northwind Labs you're proud of.",
      "Do one thing each day that isn't the search."
    ])
    // The resume read ticks "Add your resume" from the data, with why; it can't be unticked, and its button is gone.
    expect([boxes[0].checked, boxes[0].disabled]).toEqual([true, true])
    expect(boxes.slice(1).map((b) => b.checked || b.disabled)).toEqual([false, false, false, false, false, false])
    expect(within(list).queryByRole('button', { name: 'Add my resume' })).toBeNull()
    expect(
      within(list).getByRole('button', { name: /^Fact: Senior Product Manager, Monetization at Northwind Labs/ })
    ).toBeTruthy()
  })

  it('draws a card stored before the money item, ticked from the data with why (#294)', async () => {
    const card = {
      id: 'msg_plan',
      at: '2026-11-01T00:00:00.000Z',
      from: 'coach' as const,
      coach: 'career' as const,
      blocks: [{ kind: 'card' as const, card: { type: 'first-week' as const, planId: 'plan_week' } }]
    }
    await openChat({
      id: 'conv_plan',
      data: {
        conversations: [aConversation({ id: 'conv_plan', messages: [card] })],
        plans: [aFirstWeek({ id: 'plan_week', done: ['tell'], madeIn: { id: 'conv_plan', title: 'Plan' } })],
        targets: [aTarget({ id: 'tgt_1' })]
      }
    })
    const list = await screen.findByRole('list', { name: 'First-week plan' })
    const boxes = within(list).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([false, true, true, false, false, false, false])
    expect(boxes[2].disabled).toBe(true)
    expect(within(list).getByText("You've saved a job.")).toBeTruthy()
    // The US money line (#505).
    expect(boxes[4].labels?.[0].textContent).toBe(FIRST_WEEK.money)
    expect(within(list).getByRole('button', { name: 'Add my resume' })).toBeTruthy()
  })

  it('keeps its ticks after the conversation is opened again', async () => {
    const { list, repo, remount } = await plan()
    fireEvent.click(within(list).getAllByRole('checkbox')[1])
    await waitFor(async () => {
      const conv = await repo.chats.get(START_ID)
      const card = conv!.messages
        .flatMap((m) => m.blocks)
        .find((b) => b.kind === 'card' && b.card.type === 'first-week')
      const planId = card?.kind === 'card' && card.card.type === 'first-week' ? card.card.planId : ''
      expect(await repo.plans.get(planId)).toMatchObject({ kind: 'first-week', done: ['tell'] })
      // The tick is in the activity log, by the plan's id and the item, for Done so far.
      expect(await repo.activity.since()).toMatchObject([
        { kind: 'plan-step-done', ref: { collection: 'plans', id: planId, part: 'tell' } }
      ])
    })
    remount()
    const again = await screen.findByRole('list', { name: 'First-week plan' })
    expect((within(again).getAllByRole('checkbox')[1] as HTMLInputElement).checked).toBe(true)
    expect((within(again).getAllByRole('checkbox')[2] as HTMLInputElement).checked).toBe(false)
  })

  it('"Look at a job" leads to the job path', async () => {
    const { list } = await plan()
    fireEvent.click(within(list).getByRole('button', { name: 'Look at a job' }))
    expect(await within(log()).findByText(PASTE_A_JOB)).toBeTruthy()
  })
})

describe('the questions carried over from the 1.x first run', () => {
  it('saves the role wanted and what the person won’t accept as the direction, and can be changed', async () => {
    const { repo } = await start()
    pick('Changing fields')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    await factsCard()
    fireEvent.change(screen.getByLabelText('What kind of role do you want next?'), {
      target: { value: 'Product lead' }
    })
    fireEvent.change(screen.getByLabelText(/Anything you won't accept/), { target: { value: 'No relocation' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save answers' }))
    expect(await screen.findByText('You want: Product lead')).toBeTruthy()
    expect(screen.getByText("You won't accept: No relocation")).toBeTruthy()
    expect(await repo.direction()).toEqual({ wants: 'Product lead', limits: 'No relocation', skipped: false, rev: 1 })
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Change answers'))
  })

  it('Changing fields offers Roles that fit before the questions, from the facts just read (#203)', async () => {
    await start()
    pick('Changing fields')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    await factsCard()
    const roles = await screen.findByRole('group', { name: 'Roles your facts point to' })
    const questions = await screen.findByRole('group', { name: 'What you want next' }, { timeout: 3000 })
    expect(roles.compareDocumentPosition(questions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // #468: the Credential card, with its status, is offered on this route.
    expect(await within(log()).findByRole('button', { name: 'Add a credential' }, { timeout: 3000 })).toBeTruthy()
  })

  it('Not now records the direction as skipped, as the 1.x first run did', async () => {
    const { repo } = await start()
    pick('Still working and looking')
    await within(log()).findByText(RESUME_OFFER)
    attach()
    const card = (await screen.findByText('Questions for you', {}, { timeout: 3000 })).closest(
      '.ui-card'
    ) as HTMLElement
    fireEvent.click(within(card).getByRole('button', { name: 'Not now' }))
    expect(await within(card).findByText(/^Skipped/)).toBeTruthy()
    expect(await repo.direction()).toEqual({ wants: '', limits: '', skipped: true, rev: 1 })
  })
})

describe('wellbeing', () => {
  it('words of crisis get the fixed reply and support lines; "Close the support lines" folds them away and keeps them', async () => {
    const { box, repo } = await start()
    pick('Laid off or made redundant')
    await screen.findByRole('list', { name: 'First-week plan' })
    fireEvent.change(box(), { target: { value: "I don't want to be alive anymore" } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(await within(log()).findByText(CRISIS_REPLY)).toBeTruthy()
    expect(within(log()).getByText(/call or text 988/)).toBeTruthy()
    // The emergency line comes first; the card is named "Support"-kind with its title, says how to carry on, and the
    // reply has no "Written by" footer (#437). "Close the support lines" folds it and keeps the lines one press away.
    expect(document.querySelector('.chat-lines li')?.textContent).toBe('In danger right now? Call 911.')
    const support = within(log()).getByRole('group', { name: 'You can talk to someone now' })
    expect(within(support).getByText(WELLBEING_CARRY_ON)).toBeTruthy()
    const reply = support.closest('article') as HTMLElement
    expect(within(reply).queryByText(BY_CAREEROS)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close the support lines' }))
    expect(await within(log()).findByText(WELLBEING_DISMISSED)).toBeTruthy()
    expect(within(log()).getByText('Show the support lines')).toBeTruthy()
    const conv = await repo.chats.get(START_ID)
    expect(JSON.stringify(conv)).toContain('"dismissed":true')
  })

  it('a distress reply names its button group "Support", not a cut-off sentence, and has no footer (#437)', async () => {
    const { box } = await start()
    pick('Laid off or made redundant')
    await screen.findByRole('list', { name: 'First-week plan' })
    fireEvent.change(box(), { target: { value: 'I feel so hopeless about all of this' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    const group = await within(log()).findByRole('group', { name: 'Support' })
    // The person's own message is an article named "You", as each coach message is named by its coach (#438).
    const mine = within(log()).getAllByRole('article', { name: 'You' }).at(-1)!
    expect(mine.textContent).toBe('I feel so hopeless about all of this')
    expect(within(group).getByRole('button', { name: 'Show the support lines' })).toBeTruthy()
    expect(within(group.closest('article') as HTMLElement).queryByText(BY_CAREEROS)).toBeNull()
  })
})
