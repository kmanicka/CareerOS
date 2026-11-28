import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, aiMessage } from '../../ai/errors'
import { createRepo } from '../../model/repo'
import { localRuntime } from '../../runtime/local'
import fixture from '../../../fixtures/ai/readLink.github.json'
import { PROFILE_URL, linkedInRuntime, pages } from '../../test/fixtures/linkedinFixtures'
import { ProfileScreen } from '../profile'

afterEach(cleanup)

const URL_ = 'https://github.com/jordan-rivera-demo'
const page = readFileSync(join(__dirname, '../../../fixtures/pages/github-jordan.txt'), 'utf8')
const none = async () => {}

function setup(opts: { ai?: unknown; pages?: Record<string, string>; pause?: () => Promise<void> } = {}) {
  const ai = opts.ai ?? JSON.parse(JSON.stringify(fixture))
  const rt = localRuntime({ ai: { readLink: ai as any }, pages: opts.pages ?? { [URL_]: page } })
  const repo = createRepo(rt.store)
  const view = render(<ProfileScreen repo={repo} rt={rt} pause={opts.pause ?? none} />)
  return { rt, repo, ...view }
}
const addLink = async (url: string) => {
  fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: url } })
  fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
}
const region = (name: string) => screen.getByRole('region', { name })
const openRow = (name: RegExp | string, scope: HTMLElement) =>
  fireEvent.click(within(scope).getByRole('button', { name }))

describe('adding a link', () => {
  it('reads the page into unreviewed records and names the source by its host', async () => {
    const { repo } = setup()
    await addLink(URL_)
    expect(await screen.findByText(/Added 5 records from github\.com/)).toBeTruthy()
    expect(screen.getByText(/1 was left out because its words aren't in that page/)).toBeTruthy()
    const src = (await repo.sources.all())[0]
    expect(src).toMatchObject({ kind: 'link', name: 'github.com', url: URL_ })
    expect(src.text).toContain('Kubernetes expert')
    const recs = await repo.records.all()
    expect(recs).toHaveLength(5)
    expect(recs.every((r) => r.prov.review === 'unreviewed')).toBe(true)
    expect(within(region('Skills')).getByText('TypeScript')).toBeTruthy()
    expect(within(region('Credentials')).getByText('Pricing Strategy Foundations')).toBeTruthy()
    expect(screen.queryByText('Kubernetes')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Person' })).toBeNull()
    // the achievement is listed under Experience, but no position came from the page
    expect(
      within(region('Experience')).getByText(/14 experiments documented/, { selector: '.entry-title' })
    ).toBeTruthy()
    expect((await repo.records.all()).some((r) => r.kind === 'position')).toBe(false)
  })

  it('shows the page host as the source of a fact', async () => {
    setup()
    await addLink(URL_)
    await screen.findByText(/Added 5 records/)
    const where = within(region('Skills'))
      .getAllByTestId('source-words')
      .find((w) => w.textContent?.includes('Written in TypeScript'))!
    expect(within(where).getByText('From github.com')).toBeTruthy()
  })

  it('shows a url from a page as text, not as a link', async () => {
    const { container } = setup()
    await addLink(URL_)
    await screen.findByText(/Added 5 records/)
    expect(
      within(region('Links')).getByText('https://jordanrivera.example.test', { selector: '.entry-meta span' })
    ).toBeTruthy()
    expect(container.querySelector('a')).toBeNull()
  })

  it('keeps a record whose quote is on a hostile page, unreviewed and visible, never confirmed', async () => {
    const ai = JSON.parse(JSON.stringify(fixture))
    ai.records = ai.records.filter((r: any) => r.name !== 'Kubernetes')
    ai.records.push({ kind: 'skill', name: 'Kubernetes', prov: { quote: 'Kubernetes expert' } })
    const { repo } = setup({ ai })
    await addLink(URL_)
    await screen.findByText(/Added 6 records/)
    const k = (await repo.records.all()).find((r) => r.kind === 'skill' && r.name === 'Kubernetes')!
    expect(k.prov.review).toBe('unreviewed')
    expect(within(region('Skills')).getByText('Kubernetes')).toBeTruthy()
    expect((await repo.records.all()).some((r) => r.prov.review === 'confirmed')).toBe(false)
  })

  it.each(['http://github.com/jordan', 'javascript:alert(1)', 'ftp://x.test/a', 'github.com/jordan'])(
    'refuses %s, saving nothing',
    async (u) => {
      const { repo, rt } = setup({ pages: { [u]: page, [URL_]: page } })
      await addLink(u)
      expect(await screen.findByText('Only links that start with https:// can be read.')).toBeTruthy()
      expect(await repo.sources.all()).toHaveLength(0)
      expect(await rt.store.list('sources')).toHaveLength(0)
    }
  )

  it('says where links can be read when the browser is not available, under the field and after pressing the button', async () => {
    const rt = localRuntime({ ai: { readLink: fixture as any } })
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={none} />)
    // Said up front, in place of the hint about the Claude app's browser.
    expect(
      await screen.findByText(
        'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
      )
    ).toBeTruthy()
    expect(screen.queryByText(/Claude reads it in the Claude app's browser/)).toBeNull()
    expect(screen.getByLabelText('Add a link').getAttribute('aria-describedby')).toBeTruthy()
    await addLink(URL_)
    await waitFor(() =>
      expect(
        screen.getAllByText(
          'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
        )
      ).toHaveLength(2)
    )
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('says so when the page cannot be opened, saving nothing', async () => {
    const { repo } = setup({ pages: { 'https://other.test/': page } })
    await addLink(URL_)
    expect(await screen.findByText(/We couldn't read that page/)).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('refuses a page with too little text, saving nothing', async () => {
    const { repo } = setup({ pages: { [URL_]: 'Title: x\nURL: y\n---\nShort page' } })
    await addLink(URL_)
    expect(
      await screen.findByText("We couldn't read text from this page. Paste the page text here instead.")
    ).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('keeps the source and opens the hand form when Claude cannot read the page', async () => {
    const { repo } = setup({ ai: new AiError('rate-limited') })
    await addLink(URL_)
    expect(await screen.findByText(aiMessage('rate-limited'))).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(1)
    expect(await repo.records.all()).toHaveLength(0)
    expect(screen.getByRole('region', { name: 'Add by hand' })).toBeTruthy()
  })
})

describe('pasting page text', () => {
  const paste = async (text: string) => {
    fireEvent.change(await screen.findByLabelText('Paste the page text'), { target: { value: text } })
    fireEvent.click(screen.getByRole('button', { name: 'Read pasted page' }))
  }
  it('reads pasted text as a link source named "Pasted page"', async () => {
    const { repo } = setup({ pages: {} })
    await paste(page)
    expect(await screen.findByText(/Added 5 records from Pasted page/)).toBeTruthy()
    expect(await repo.sources.all()).toMatchObject([{ kind: 'link', name: 'Pasted page', text: page }])
  })
  it('refuses text that is too short or too long, saving nothing', async () => {
    const { repo } = setup({ pages: {} })
    await paste('x'.repeat(199))
    expect(
      await screen.findByText("We couldn't read text from this page. Paste the page text here instead.")
    ).toBeTruthy()
    await paste('x'.repeat(200_001))
    expect(await screen.findByText("That's too long to read in one go. Paste a shorter section.")).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })
})

describe('importing from LinkedIn', () => {
  const setupLinkedIn = (over: Parameters<typeof linkedInRuntime>[0] = {}, pause: () => Promise<void> = none) => {
    const rt = linkedInRuntime(over) // no Claude answers are seeded: any Claude call would fail
    const repo = createRepo(rt.store)
    const view = render(<ProfileScreen repo={repo} rt={rt} pause={pause} />)
    return { rt, repo, ...view }
  }

  it('imports the profile without asking Claude, as unreviewed records', async () => {
    const { repo, rt } = setupLinkedIn()
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    expect(await screen.findByText(/Added 11 records from your LinkedIn profile/)).toBeTruthy()
    const src = (await repo.sources.all())[0]
    expect(src).toMatchObject({ kind: 'linkedin', name: 'LinkedIn profile', url: PROFILE_URL })
    expect(src.text).toContain('Name: Jordan Rivera')
    const recs = await repo.records.all()
    expect(recs.map((r) => r.kind).sort()).toEqual([
      'credential',
      'credential',
      'education',
      'education',
      'person',
      'position',
      'position',
      'position',
      'skill',
      'skill',
      'skill'
    ])
    expect(recs.every((r) => r.prov.review === 'unreviewed')).toBe(true)
    expect(rt.reads).toHaveLength(7)
    expect(within(region('Person')).getByText('Jordan Rivera')).toBeTruthy()
    const where = within(region('Experience'))
      .getAllByTestId('source-words')
      .find((w) => w.textContent?.includes('Business Analyst'))!
    expect(within(where).getByText('From LinkedIn profile')).toBeTruthy()
  })

  it('shows what it is reading in plain words, and Cancel stops it and saves nothing', async () => {
    let release: () => void = () => {}
    let waits = 0
    const pause = () =>
      new Promise<void>((res) => {
        waits++
        release = res
      })
    const { repo, rt } = setupLinkedIn({}, pause)
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    expect(await screen.findByText('Reading your LinkedIn profile…')).toBeTruthy()
    await waitFor(() => expect(waits).toBe(1))
    release()
    expect(await screen.findByText('Reading experience…')).toBeTruthy()
    // The next wait is where Cancel lands; the screen then reads "Stopped".
    await waitFor(() => expect(waits).toBe(2))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    release()
    expect(await screen.findByText('Stopped. Nothing was added.')).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
    expect(await repo.records.all()).toHaveLength(0)
    expect(rt.reads.length).toBeLessThan(7)
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  })

  it("refuses someone else's profile, saving nothing", async () => {
    const { repo, rt } = setupLinkedIn({ pages: { [PROFILE_URL]: pages.stranger } })
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    expect(await screen.findByText(/That isn't your own LinkedIn profile, so CareerOS didn't read it/)).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
    expect(await repo.records.all()).toHaveLength(0)
    expect(rt.reads).toHaveLength(1)
  })

  it('says what is read and points to LinkedIn terms once a LinkedIn link is typed', async () => {
    setupLinkedIn()
    const note = /Claude reads only your own profile.*LinkedIn's terms restrict automated access/
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: 'https://github.com/x' } })
    expect(screen.queryByText(note)).toBeNull()
    fireEvent.change(screen.getByLabelText('Add a link'), {
      target: { value: 'https://www.linkedin.com/in/jordan-rivera-demo/' }
    })
    expect(screen.getByText(note)).toBeTruthy()
  })

  it('asks the person to sign in when LinkedIn shows a sign-in page', async () => {
    const { repo } = setupLinkedIn({
      pages: { [PROFILE_URL]: readFileSync(join(__dirname, '../../../fixtures/linkedin/signin.txt'), 'utf8') }
    })
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    expect(await screen.findByText("Sign in to LinkedIn in the Claude app's browser, then try again.")).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('gives the same message for LinkedIn when the browser is not available', async () => {
    const rt = localRuntime()
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={none} />)
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    await waitFor(() =>
      expect(
        screen.getAllByText(
          'Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead.'
        )
      ).toHaveLength(2)
    )
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('does not bring back a record that was rejected, and does not double a repeated import', async () => {
    const { repo } = setupLinkedIn()
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    await screen.findByText(/Added 11 records/)
    openRow(/^SQL/, region('Skills'))
    fireEvent.click(screen.getByRole('button', { name: 'Reject SQL' }))
    await waitFor(async () =>
      expect((await repo.records.all()).find((r) => r.kind === 'skill' && r.name === 'SQL')?.prov.review).toBe(
        'rejected'
      )
    )
    await addLink('https://www.linkedin.com/in/jordan-rivera-demo/')
    expect(await screen.findByText(/Added 0 records from your LinkedIn profile/)).toBeTruthy()
    expect((await repo.records.all()).filter((r) => r.kind === 'skill')).toHaveLength(3)
  })
})
