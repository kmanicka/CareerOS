// The job conversation and the fit read (docs/specs/chat.md, #163), through the whole app: routes, rail and canvas.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import posting from '../../../fixtures/ai/readPosting.acme.json'
import { App } from '../../App'
import type { Repo } from '../../model/repo'
import type { Direction, EligibilityAnswer, FitRead, Rec, Target } from '../../model/types'
import { AT, aRecord, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { RECORDS, REQUIREMENTS, TARGET } from '../../test/fixtures/fitFixtures'
import { SPONSOR_HELP } from '../messages'

const POSTING = readFileSync(join(__dirname, '../../../fixtures/postings/acme-senior-pm.txt'), 'utf8')
const ACME_URL = 'https://boards.acme.example.test/jobs/4012'
const GLOBEX_URL = 'https://jobs.globex.example.test/88'
const SKIP_LINE = "A skip means this posting asks for things your facts don't show yet. It isn't a verdict on you."
/** The work deal-breaker asks about authorisation in the country searched; no answer yet names none (PRD 9.9). */
const WORK_Q = 'Are you authorized to work in the US?'

// Jordan's roles with fixed dates, so the years counted from them don't change as time passes: seven years in all.
const DATED: Rec[] = RECORDS.map((r) =>
  r.id === 'rec_pos_senior' && r.kind === 'position'
    ? { ...r, end: '2026-10' }
    : r.id === 'rec_pos_dash' && r.kind === 'position'
      ? { ...r, start: '2019-01' }
      : r
)
const FLOOR: Direction = { wants: '', limits: 'Nothing under $140k', skipped: false }
const yes = (key: string, asked = key): EligibilityAnswer => ({
  key,
  kind: 'other',
  asked,
  answer: 'yes',
  updatedAt: AT
})
/** The work and place questions of the Acme job, answered yes. */
const ANSWERED = [
  { ...yes('work-authorization', REQUIREMENTS[0].text), kind: 'work-authorization' as const },
  yes('location:chicago, il (hybrid, 2 days in office)')
]

/** Claude's fit answer, with the fixture's requirement ids mapped to the job's own, in the order the prompt lists them. */
function fitAnswer(over: Partial<typeof answer> = {}) {
  return (prompt: string) => {
    const ids = [...prompt.matchAll(/^\[(req_[^\]]+)\] \(/gm)].map((m) => m[1])
    const map: Record<string, string> = Object.fromEntries(REQUIREMENTS.map((r, i) => [r.id, ids[i] ?? r.id]))
    const a = JSON.parse(JSON.stringify({ ...answer, ...over })) as typeof answer
    return {
      ...a,
      items: a.items.map((i) => ({ ...i, requirementId: map[i.requirementId] })),
      gaps: a.gaps.map((g) => map[g])
    }
  }
}

beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})
afterEach(cleanup)

async function boot(
  hash: string,
  o: { data?: StoreData; direction?: Direction; answers?: EligibilityAnswer[]; ai?: Record<string, unknown> } = {}
): Promise<{ repo: Repo; asked: Record<string, string[]> }> {
  location.hash = hash
  const rt = fakeRuntime({
    ai: { readPosting: () => JSON.parse(JSON.stringify(posting)), assessFit: fitAnswer(), ...o.ai },
    pages: { [ACME_URL]: POSTING, [GLOBEX_URL]: POSTING }
  })
  const repo = await seededRepo(rt, { records: DATED, ...o.data })
  if (o.direction) await repo.setDirection(o.direction)
  for (const a of o.answers ?? []) await repo.setAnswer(a)
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('navigation', { name: 'Main' })
  return { repo, asked: rt.asked }
}

const log = () => screen.getByRole('log', { name: 'Conversation' })
const card = (kind: string) =>
  within(log())
    .queryAllByText(kind, { selector: '.ui-card-kind' })
    .map((k) => k.closest('.ui-card') as HTMLElement)
const lastCard = (kind: string) => {
  const c = card(kind).at(-1)
  if (!c) throw new Error(`No ${kind} card yet`)
  return c
}
const send = (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Message' })
  fireEvent.paste(box, { clipboardData: { getData: () => text } })
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}
const jobConvs = async (repo: Repo) => (await repo.chats.list()).filter((c) => c.topic.kind === 'job')
const acme = (over: Partial<Target> = {}): Target => ({ ...TARGET, ...over })
const fitRead = (over: Partial<FitRead> = {}): FitRead => ({
  id: 'fit_1',
  targetId: TARGET.id,
  createdAt: AT,
  items: [
    { requirementId: 'req_gate', result: 'met', recordIds: [], note: 'You said you can meet this.' },
    { requirementId: 'req_years', result: 'met', recordIds: ['rec_pos_senior'], note: 'n' },
    { requirementId: 'req_payments', result: 'transferable', recordIds: ['rec_ach_pricing'], note: 'n' },
    { requirementId: 'req_sql', result: 'met', recordIds: ['rec_skill_sql'], note: 'n' }
  ],
  gaps: ['req_payments'],
  verdict: 'apply-with-referral',
  reason: 'You have the product background, but nothing shows payments software.',
  ...over
})

describe('reading a job in a conversation', () => {
  it('after “Look at a job”, the next posting is read at once, with no second “Read this as a job” step', async () => {
    await boot('#/c/new')
    await screen.findByRole('log', { name: 'Conversation' })
    fireEvent.click(screen.getByRole('button', { name: 'Look at a job' }))
    await within(log()).findByText("Paste the job's link or the posting text here. Nothing is read until you choose.")
    send(POSTING)
    await screen.findByRole('heading', { level: 1, name: 'Acme · Senior Product Manager, Payments' }, { timeout: 3000 })
    expect(screen.queryByRole('button', { name: 'Read this as a job' })).toBeNull()
  })

  it('offers Try again and Paste the text instead when a link can’t be read, and the advice matches the button', async () => {
    await boot('#/c/new')
    await screen.findByRole('log', { name: 'Conversation' })
    send('https://nowhere.example.test/jobs/1')
    fireEvent.click(await within(log()).findByRole('button', { name: 'Read this job' }))
    const again = await within(log()).findByRole('button', { name: 'Try again' }, { timeout: 3000 })
    expect(again).toBeTruthy()
    expect(within(log()).getByRole('button', { name: 'Open Jobs' })).toBeTruthy()
    fireEvent.click(within(log()).getByRole('button', { name: 'Paste the text instead' }))
    expect(await within(log()).findByText(/Copy the posting's text from the page and paste it here/)).toBeTruthy()
  })

  it('reads a pasted posting as a job, opens its own conversation, asks the deal-breakers first, then reads the fit', async () => {
    const { repo, asked } = await boot('#/c/new', { direction: FLOOR })
    await screen.findByRole('log', { name: 'Conversation' })
    send(POSTING)
    fireEvent.click(await within(log()).findByRole('button', { name: 'Read this as a job' }))

    // The job conversation opens, titled by code, with the Job card drawn from the saved job.
    await screen.findByRole('heading', { level: 1, name: 'Acme · Senior Product Manager, Payments' })
    const job = await waitFor(() => lastCard('Job'))
    expect(
      within(job).getByText('Chicago, IL (hybrid, 2 days in office) · $150,000 - $180,000 plus bonus')
    ).toBeTruthy()
    expect(within(within(job).getByRole('list', { name: 'Must-haves' })).getAllByRole('listitem')).toHaveLength(3)
    expect(within(job).getByRole('list', { name: 'Nice to have' })).toBeTruthy()

    // Every unknown deal-breaker is asked together, in one card, sponsorship first, and nothing goes to Claude yet.
    const q = await waitFor(() => lastCard('Questions for this job'))
    const groups = within(q)
      .getAllByRole('group')
      .filter((g) => g.classList.contains('chat-question'))
      .map((g) => g.getAttribute('aria-label'))
    expect(groups).toEqual([
      'Will you need them to sponsor you?',
      WORK_Q,
      'Acme lists this: Chicago, IL (hybrid, 2 days in office)'
    ])
    // Sponsorship and work are Yes or No, with the posting's own words; place adds "Yes, with adjustments" (#430).
    expect(within(q).getByText(/^Doesn’t sponsor: “.*without sponsorship”$/)).toBeTruthy()
    expect(
      within(q).queryByRole('button', { name: 'Yes, with adjustments: Will you need them to sponsor you?' })
    ).toBeNull()
    expect(within(q).queryByRole('button', { name: `Yes, with adjustments: ${WORK_Q}` })).toBeNull()
    expect(within(q).getByText(SPONSOR_HELP)).toBeTruthy()
    expect(within(q).queryByRole('button', { name: /With sponsorship/ })).toBeNull()
    expect(asked.assessFit).toHaveLength(0)
    fireEvent.click(within(q).getByRole('button', { name: 'No: Will you need them to sponsor you?' }))
    fireEvent.click(await within(q).findByRole('button', { name: `Yes: ${WORK_Q}` }))
    expect(asked.assessFit).toHaveLength(0)
    fireEvent.click(await within(q).findByRole('button', { name: /^Yes: Acme lists this/ }))

    const fit = await waitFor(() => lastCard('Fit read'))
    const rows = within(fit).getByRole('list', { name: 'Deal-breakers, checked first' })
    expect(
      within(rows)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual([
      `Work authorisation${REQUIREMENTS[0].text} · you said yesMet`,
      'Location and office daysChicago, IL (hybrid, 2 days in office) · you said yesMet',
      'Pay$150,000 - $180,000 plus bonus · at or above your lowest figure of $140,000Met'
    ])
    // What the posting says about sponsorship, with its words, beside the person's answer.
    const sponsor = within(fit).getByRole('list', { name: 'Sponsorship' })
    expect(sponsor.textContent).toContain('Doesn’t sponsor')
    expect(sponsor.textContent).toContain('You said you won’t need sponsorship.')
    // The verdict is a heading under the card's title (#438).
    expect(within(fit).getByRole('heading', { level: 4, name: 'Apply, with a referral' })).toBeTruthy()
    expect(within(fit).queryByText(SKIP_LINE)).toBeNull()
    expect(within(fit).getByText(/Ask who you know at Acme for a referral/)).toBeTruthy()
    expect(asked.assessFit).toHaveLength(1)

    // The coach's sentences are built by code from the read and the records, with chips, and checked.
    expect(
      await within(log()).findByText(
        'The read rests most on your role as Senior Product Manager, Monetization at Northwind Labs.'
      )
    ).toBeTruthy()
    expect(
      within(log()).getByRole('button', { name: /^Checked against \d of your facts(, \d needs? your OK)?$/ })
    ).toBeTruthy()

    // One conversation for the job, under Jobs in the rail; the topic conversation keeps its own Job card.
    const convs = await jobConvs(repo)
    expect(convs).toHaveLength(1)
    expect(convs[0].title).toBe('Acme · Senior Product Manager, Payments')
    const rail = await screen.findByRole('navigation', { name: 'Conversations' })
    expect(await within(rail).findByRole('link', { name: /Acme · Senior Product Manager, Payments/ })).toBeTruthy()
    expect(within(rail).getByRole('heading', { name: 'Jobs' })).toBeTruthy()
    const topic = (await repo.chats.list()).find((c) => c.topic.kind === 'topic')!
    const kept = await repo.chats.get(topic.id)
    expect(kept!.messages.flatMap((m) => m.blocks).some((b) => b.kind === 'card' && b.card.type === 'job')).toBe(true)
  })

  it('opens the same conversation when the same link is read again, without a second job', async () => {
    const { repo } = await boot('#/c/new', { direction: FLOOR, answers: ANSWERED })
    await screen.findByRole('log', { name: 'Conversation' })
    send(ACME_URL)
    fireEvent.click(await within(log()).findByRole('button', { name: 'Read this job' }))
    await screen.findByRole('heading', { level: 1, name: 'Acme · Senior Product Manager, Payments' })
    await waitFor(() => lastCard('Fit read'))
    const first = (await jobConvs(repo))[0].id

    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('New conversation'))
    send(ACME_URL)
    fireEvent.click(await within(log()).findByRole('button', { name: 'Read this job' }))
    await waitFor(() => expect(location.hash).toBe(`#/c/${first}`))
    expect(await repo.targets.all()).toHaveLength(1)
    expect(await jobConvs(repo)).toHaveLength(1)
  })

  it('reads several links one at a time, each job its own card, with a Batch summary at the end', async () => {
    await boot('#/c/new')
    await screen.findByRole('log', { name: 'Conversation' })
    send(`${ACME_URL}\n${GLOBEX_URL}\nhttps://nowhere.example.test/1`)
    expect(await within(log()).findByText("Those are 3 links. I won't open any of them until you say so.")).toBeTruthy()
    fireEvent.click(within(log()).getByRole('button', { name: 'Read all (up to 10)' }))
    // The batch asks its questions once; Continue goes on without them, reading only the fits that don't need them.
    const run = await waitFor(() => lastCard('Jobs to read'))
    expect(card('Questions for these jobs')).toHaveLength(1)
    fireEvent.click(within(run).getByRole('button', { name: 'Continue' }))
    const batch = await waitFor(() => lastCard('Batch summary'))
    expect(within(batch).getByRole('heading', { name: '2 of 3 read as jobs' })).toBeTruthy()
    expect(within(batch).getByText('1 couldn’t be read; the reason is above.')).toBeTruthy()
    // A conversation titled for what was pasted takes the jobs' own names (#219).
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Acme · Senior Product Manager, Payments and 1 more$/ })
    ).toBeTruthy()
    expect(card('Job')).toHaveLength(2)
    // Neither job's deal-breakers are answered yet, so both wait on a question, each with its next step.
    const waiting = within(batch).getByRole('list', { name: 'Questions to answer first' })
    expect(within(waiting).getAllByRole('listitem')).toHaveLength(2)
    expect(within(waiting).getAllByText('Next:')).toHaveLength(2)
    // Open takes each job to its own conversation.
    fireEvent.click(within(batch).getAllByRole('button', { name: /^Open / })[1])
    await screen.findByRole('heading', { level: 1, name: 'Acme · Senior Product Manager, Payments' })
  })
})

describe('deal-breakers and the verdict', () => {
  it('a No to a deal-breaker is a Skip, whatever the skills, and Claude is not asked', async () => {
    const { asked } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()] },
      direction: FLOOR
    })
    const q = await waitFor(() => lastCard('Questions for this job'))
    fireEvent.click(within(q).getByRole('button', { name: `No: ${WORK_Q}` }))
    const fit = await waitFor(() => lastCard('Fit read'))
    const verdict = within(fit).getByText('Skip this one')
    // Skip is neutral, never red, with the fixed skip line.
    expect(verdict.className).toContain('neutral')
    expect(within(fit).getByText(SKIP_LINE)).toBeTruthy()
    expect(within(fit).getByText(`A deal-breaker isn’t met: ${REQUIREMENTS[0].text}.`)).toBeTruthy()
    expect(within(fit).getByText('Not met')).toBeTruthy()
    expect(within(fit).getByText(/Put this time into a better-fit job/)).toBeTruthy()
    expect(within(fit).queryByRole('button', { name: /Tailor a resume/ })).toBeNull()
    expect(
      await within(log()).findByText(
        `${REQUIREMENTS[0].text} is a deal-breaker here, so I stopped there instead of reading the rest.`
      )
    ).toBeTruthy()
    expect(asked.assessFit).toHaveLength(0)
  })

  it('reads too few years as a gap, never a Skip or a deal-breaker (#204)', async () => {
    const short: Rec[] = [
      ...RECORDS.filter((r) => r.kind !== 'position'),
      aRecord('position', {
        id: 'rec_short',
        organization: 'Northwind Labs',
        title: 'Product Manager',
        start: '2022-01',
        end: '2024-12'
      })
    ]
    await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()], records: short },
      direction: FLOOR,
      answers: ANSWERED
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    const rows = within(fit)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '')
    expect(rows.some((t) => t.startsWith('Years of experience'))).toBe(false)
    expect(within(fit).queryByText('Skip this one')).toBeNull()
  })

  it.each([
    ['apply', 'Apply', false],
    ['apply-with-referral', 'Apply, with a referral', false],
    ['skip', 'Skip this one', true]
  ] as const)('shows the fit read’s verdict %s in words', async (verdict, words, skip) => {
    await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()] },
      direction: FLOOR,
      answers: ANSWERED,
      ai: {
        assessFit: fitAnswer({
          verdict,
          reason: skip ? 'This one does not fit well enough to be worth your time.' : answer.reason,
          // Apply needs every core requirement shown, so its read shows payments too.
          ...(verdict === 'apply'
            ? {
                items: answer.items.map((i) => (i.requirementId === 'req_payments' ? { ...i, result: 'met' } : i)),
                gaps: []
              }
            : {})
        })
      }
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(within(fit).getByText(words, { selector: '.ui-verdict' })).toBeTruthy()
    expect(!!within(fit).queryByText(SKIP_LINE)).toBe(skip)
  })

  it('keeps an answer for other jobs: a second job with the same must-have does not ask again', async () => {
    const globex = acme({
      id: 'tgt_globex',
      sourceId: 'src_globex',
      company: 'Globex',
      location: undefined,
      pay: undefined
    })
    const { repo } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme({ location: undefined, pay: undefined }), globex] }
    })
    const q = await waitFor(() => lastCard('Questions for this job'))
    fireEvent.click(within(q).getByRole('button', { name: `Yes: ${WORK_Q}` }))
    await waitFor(() => lastCard('Fit read'))
    expect((await repo.answers()).map((a) => a.key)).toEqual(['work-authorization'])

    location.hash = '#/c/new?job=tgt_globex&then=fit'
    await screen.findByRole('heading', { level: 1, name: 'Globex · Senior Product Manager, Payments' })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(card('Questions for this job')).toHaveLength(0)
    expect(within(fit).getByText(`${REQUIREMENTS[0].text} · you said yes`)).toBeTruthy()
  })
})

describe('the job’s own conversation', () => {
  it('Talk about this job on Jobs opens that job’s conversation, and the same one every time', async () => {
    const globex = acme({ id: 'tgt_globex', sourceId: 'src_globex', company: 'Globex', role: 'Analyst' })
    const { repo } = await boot('#/targets', {
      data: { targets: [acme(), globex], fitReads: [fitRead()] },
      direction: FLOOR,
      answers: ANSWERED
    })
    const talk = async (title: string) => {
      fireEvent.click(await screen.findByRole('button', { name: `Edit ${title}` }))
      fireEvent.click(screen.getByRole('link', { name: `Talk about this job: ${title}` }))
      await screen.findByRole('heading', { level: 1, name: title })
    }
    await talk('Acme · Senior Product Manager, Payments')
    // A job read before brings its fit read along, with its gaps, and the conversation offers Read my fit.
    const fit = await waitFor(() => lastCard('Fit read'))
    const gap = within(within(fit).getByRole('list', { name: 'Gaps' })).getByRole('listitem')
    expect(gap.textContent).toBe('Experience shipping payments or billing softwareMust-haveRelated work')
    expect(within(lastCard('Job')).getByRole('button', { name: 'Read my fit' })).toBeTruthy()
    const [one] = await jobConvs(repo)
    expect(one.topic).toEqual({ kind: 'job', targetId: TARGET.id })

    location.hash = '#/targets'
    await talk('Globex · Analyst')
    location.hash = '#/targets'
    await talk('Acme · Senior Product Manager, Payments')
    expect(location.hash).toBe(`#/c/${one.id}`)
    const convs = await jobConvs(repo)
    expect(convs.map((c) => c.title).sort()).toEqual(['Acme · Senior Product Manager, Payments', 'Globex · Analyst'])
  })

  it('leaves out a sentence that rests on a fact rejected since the read, and says so', async () => {
    const rejected = DATED.map((r) =>
      r.id === 'rec_pos_senior' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r
    )
    await boot(`#/c/new?job=${TARGET.id}`, {
      data: { targets: [acme()], fitReads: [fitRead()], records: rejected },
      direction: FLOOR,
      answers: ANSWERED
    })
    const left = await within(log()).findByText('Part of this was left out. See why.')
    fireEvent.click(left)
    expect(within(log()).getByText('The left-out sentence used a fact you rejected.')).toBeTruthy()
    // The rest still shows, with its chips and the check line.
    expect(
      within(log()).getByText(/The nearest you have to one of their asks: Led the migration to usage-based pricing/)
    ).toBeTruthy()
    expect(
      within(log()).getByRole('button', { name: /^Checked against 1 of your facts, 1 needs your OK$/ })
    ).toBeTruthy()
  })

  it('removes a job from its card, with Undo putting it back', async () => {
    const { repo } = await boot(`#/c/new?job=${TARGET.id}`, {
      data: {
        targets: [acme()],
        fitReads: [fitRead()],
        sources: [{ id: TARGET.sourceId, kind: 'posting', name: 'Acme', text: 't', addedAt: AT }]
      }
    })
    const job = await waitFor(() => lastCard('Job'))
    fireEvent.click(within(job).getByRole('button', { name: 'Remove Acme · Senior Product Manager, Payments' }))
    const undo = await within(log()).findAllByRole('button', {
      name: 'Undo: put back Acme · Senior Product Manager, Payments'
    })
    expect(await repo.targets.all()).toHaveLength(0)
    expect(await repo.fitReads.all()).toHaveLength(0)
    fireEvent.click(undo[0])
    await waitFor(async () => expect(await repo.targets.all()).toHaveLength(1))
    expect(await repo.fitReads.all()).toHaveLength(1)
    expect(await repo.sources.get(TARGET.sourceId)).toBeTruthy()
    expect(await waitFor(() => within(lastCard('Job')).getByRole('button', { name: /^Open / }))).toBeTruthy()
  })

  it('drafts the “who do you know?” note from the fit read when no contact is saved', async () => {
    await boot(`#/c/new?job=${TARGET.id}`, {
      data: { targets: [acme()], fitReads: [fitRead()] },
      direction: FLOOR,
      answers: ANSWERED
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    fireEvent.click(within(fit).getByRole('button', { name: 'Draft a “who do you know?” note' }))
    expect(await waitFor(() => lastCard('Draft message · “who do you know?”'))).toBeTruthy()
  })
})

describe('one verdict for a job, wherever it is shown', () => {
  /** The verdict words on the job screen, after the conversation has shown its card. */
  const jobScreen = async () => {
    location.hash = `#/targets/${TARGET.id}`
    await screen.findByRole('heading', { level: 1, name: 'Acme · Senior Product Manager, Payments' })
    return screen.findByRole('region', { name: 'Deal-breakers, checked first' })
  }

  it('a failed deal-breaker is Skip in the conversation, on the job screen and on Jobs', async () => {
    const { repo } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()], fitReads: [fitRead()] },
      direction: FLOOR,
      answers: [{ ...ANSWERED[0], answer: 'no' }, ANSWERED[1]]
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    await waitFor(() => expect(within(fit).getByText('Skip this one', { selector: '.ui-verdict' })).toBeTruthy())
    await waitFor(async () => expect((await repo.targets.get(TARGET.id))!.tier).toBe(4))
    await jobScreen()
    expect(screen.getByRole('heading', { name: 'Skip this one' })).toBeTruthy()
    expect(screen.getByText(SKIP_LINE)).toBeTruthy()
    expect(screen.getByText(`A deal-breaker isn’t met: ${REQUIREMENTS[0].text}.`)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Apply/ })).toBeNull()
  })

  it('an unknown deal-breaker is the same question before any verdict, in both places', async () => {
    await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()], fitReads: [fitRead()] },
      direction: FLOOR
    })
    const q = await waitFor(() => lastCard('Questions for this job'))
    expect(within(q).getByRole('group', { name: WORK_Q })).toBeTruthy()
    expect(within(q).getByText(`Acme asks: ${REQUIREMENTS[0].text}`)).toBeTruthy()
    // The read from before shows no verdict until the deal-breaker is answered.
    expect(within(lastCard('Fit read')).queryByText(/^Apply|^Skip this one/, { selector: '.ui-verdict' })).toBeNull()
    const dbs = within(await jobScreen())
    expect(dbs.getByRole('group', { name: WORK_Q })).toBeTruthy()
    expect(dbs.getByRole('button', { name: `No: ${WORK_Q}` })).toBeTruthy()
    expect(dbs.queryByRole('button', { name: `Yes, with adjustments: ${WORK_Q}` })).toBeNull()
    expect(screen.queryByRole('heading', { name: /^Apply|^Skip this one/ })).toBeNull()
  })

  it('with every deal-breaker met, both show the read’s own verdict', async () => {
    await boot(`#/c/new?job=${TARGET.id}`, {
      data: { targets: [acme()], fitReads: [fitRead({ verdict: 'apply' })] },
      direction: FLOOR,
      answers: ANSWERED
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(within(fit).getByText('Apply', { selector: '.ui-verdict' })).toBeTruthy()
    const dbs = within(await jobScreen())
    expect(dbs.getAllByText('Met')).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'Apply' })).toBeTruthy()
    expect(screen.queryByText(SKIP_LINE)).toBeNull()
  })
})

describe('stopping a read', () => {
  it('Stop while Claude reads the posting saves nothing and says so', async () => {
    let finish = () => {}
    const { repo } = await boot('#/c/new', {
      ai: {
        readPosting: () =>
          new Promise((done) => {
            finish = () => done(JSON.parse(JSON.stringify(posting)))
          })
      }
    })
    await screen.findByRole('log', { name: 'Conversation' })
    send(POSTING)
    fireEvent.click(await within(log()).findByRole('button', { name: 'Read this as a job' }))
    expect(await screen.findByText('Reading the posting…', { selector: '.ui-status-text' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Stop' })[0])
    finish()
    expect(await within(log()).findByText('Stopped. Nothing more was read.')).toBeTruthy()
    expect(await repo.targets.all()).toEqual([])
    expect(await jobConvs(repo)).toEqual([])
  })
})

describe('the fit read’s order and Skip wording (#204)', () => {
  const NEEDS: EligibilityAnswer[] = [
    { ...yes('sponsorship', 'Will you need them to sponsor you?'), kind: 'sponsorship' },
    yes('location:chicago, il (hybrid, 2 days in office)')
  ]
  it('a Skip the employer causes says so instead of the skip line, and offers “I still care about Acme”', async () => {
    const { asked } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()] },
      direction: FLOOR,
      answers: NEEDS
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    expect(within(fit).getByText('Skip this one')).toBeTruthy()
    expect(within(fit).getByText('This employer says it won’t sponsor. That isn’t about you.')).toBeTruthy()
    expect(within(fit).queryByText(SKIP_LINE)).toBeNull()
    expect(within(within(fit).getByRole('list', { name: 'Sponsorship' })).getByText(/without sponsorship/)).toBeTruthy()
    expect(asked.assessFit).toHaveLength(0)
    fireEvent.click(within(fit).getByRole('button', { name: 'I still care about Acme' }))
    expect(
      await within(log()).findAllByText(/^Draft message/, { selector: '.ui-card-kind' }, { timeout: 3000 })
    ).toBeTruthy()
  })

  it('shows phrases that may not be needed for the job, and never as gaps', async () => {
    const native = { id: 'req_native', text: 'Native English speaker', tier: 'core' as const, quote: 'q' }
    await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme({ requirements: [...REQUIREMENTS, native] })] },
      direction: FLOOR,
      answers: ANSWERED
    })
    const fit = await waitFor(() => lastCard('Fit read'))
    const part = within(fit).getByRole('list', { name: 'May not be needed for the job' })
    expect(within(part).getByText('Native English speaker')).toBeTruthy()
    expect(within(fit).getByText('Postings often ask for these without needing them. They aren’t gaps.')).toBeTruthy()
    const gaps = within(fit).queryByRole('list', { name: 'Gaps' })
    expect(gaps?.textContent ?? '').not.toContain('Native English speaker')
  })

  it('keeps “Yes, with adjustments” for this job only, and the coach never asks what they are', async () => {
    const { repo } = await boot(`#/c/new?job=${TARGET.id}&then=fit`, {
      data: { targets: [acme()] },
      direction: FLOOR,
      answers: [ANSWERED[0]]
    })
    const q = await waitFor(() => lastCard('Questions for this job'))
    fireEvent.click(within(q).getByRole('button', { name: /^Yes, with adjustments: Acme lists this/ }))
    await waitFor(() => lastCard('Fit read'))
    const kept = (await repo.answers()).find((a) => a.key.startsWith('location:'))
    expect(kept).toMatchObject({
      key: `location:chicago, il (hybrid, 2 days in office)@${TARGET.id}`,
      answer: 'with-adjustments'
    })
    expect(within(log()).queryByText(/what (?:are|is) the adjustment/i)).toBeNull()
  })
})

describe('Things a reader may ask about, while tailoring (#206)', () => {
  it('a job conversation opened from the tailored resume shows the card at once', async () => {
    await boot(`#/c/new?job=${TARGET.id}&then=flags`, { data: { targets: [acme()] } })
    expect(await waitFor(() => lastCard('Things a reader may ask about'), { timeout: 3000 })).toBeTruthy()
  })
})
