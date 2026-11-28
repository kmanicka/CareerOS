import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { quoteInSource } from '../../honesty/checks'
import { localRuntime } from '../../runtime/local'
import { parseLinkedInUrl } from '../../ingest/linkedinUrl'
import { LinkedInReadError, SIGN_IN_MESSAGE, SignInError, Stopped, importLinkedIn, readLinkedIn } from './importProfile'
import { linkedInDrafts } from './toSource'
import { PROFILE_URL, linkedInRuntime, pages } from '../../test/fixtures/linkedinFixtures'

const none = async () => {}
const D = (s: string) => `${PROFILE_URL}details/${s}/`

describe('parseLinkedInUrl', () => {
  it('accepts a profile link on linkedin.com or www.linkedin.com', () => {
    expect(parseLinkedInUrl('https://www.linkedin.com/in/jordan-rivera-demo/')).toEqual({
      vanity: 'jordan-rivera-demo',
      url: PROFILE_URL
    })
    expect(parseLinkedInUrl('https://linkedin.com/in/jordan-rivera-demo')).toEqual({
      vanity: 'jordan-rivera-demo',
      url: PROFILE_URL
    })
    expect(parseLinkedInUrl(' https://www.linkedin.com/in/jordan-rivera-demo/details/skills/?x=1 ')?.vanity).toBe(
      'jordan-rivera-demo'
    )
  })
  it.each([
    'http://www.linkedin.com/in/jordan',
    'https://www.linkedin.com/company/northwind',
    'https://www.linkedin.com/in/',
    'https://www.linkedin.com/jobs/view/1',
    'https://fake-linkedin.com/in/jordan',
    'https://linkedin.com.evil.test/in/jordan',
    'https://www.linkedin.com.evil.test/in/jordan',
    'https://m.linkedin.com/in/jordan',
    'https://github.com/jordan',
    'not a link'
  ])('does not take %s', (u) => {
    expect(parseLinkedInUrl(u)).toBeNull()
  })
})

describe('importing a profile', () => {
  it('reads the profile and its four detail pages, one at a time, waiting between reads', async () => {
    const rt = linkedInRuntime()
    const pause = vi.fn(none)
    const progress: string[] = []
    const { profile, warnings } = await readLinkedIn(rt, PROFILE_URL, { pause, onProgress: (t) => progress.push(t) })
    expect(rt.reads).toEqual([
      `text ${PROFILE_URL}`,
      `tree ${D('experience')}`,
      `text ${D('experience')}`,
      `tree ${D('education')}`,
      `text ${D('education')}`,
      `tree ${D('skills')}`,
      `tree ${D('certifications')}`
    ])
    expect(pause).toHaveBeenCalledTimes(rt.reads.length - 1)
    expect(progress).toEqual([
      'Reading your LinkedIn profile…',
      'Reading experience…',
      'Reading education…',
      'Reading skills…',
      'Reading licenses and certifications…'
    ])
    expect(warnings).toEqual([])
    expect(profile.intro).toMatchObject({
      firstName: 'Jordan',
      lastName: 'Rivera',
      location: 'Austin, Texas, United States'
    })
    expect(profile.about).toContain('eight years in B2B software')
    expect(profile.experience.map((e) => e.title)).toEqual([
      'Senior Product Manager, Monetization',
      'Product Manager, Growth',
      'Business Analyst'
    ])
    expect(profile.education).toHaveLength(2)
    expect(profile.skills.map((s) => s.name)).toEqual(['Product strategy', 'Pricing and packaging', 'SQL'])
    expect(profile.certifications.map((c) => c.name)).toEqual([
      'Certified Product Owner',
      'Pricing Strategy Foundations'
    ])
  })

  it('returns a linkedin source whose text is the profile, with records that are all quoted from it', async () => {
    const rt = linkedInRuntime()
    const src = await importLinkedIn(rt, PROFILE_URL, { pause: none })
    expect(src).toMatchObject({ kind: 'linkedin', name: 'LinkedIn profile', url: PROFILE_URL })
    expect(src.id).toMatch(/^src_/)
    expect(src.text).toContain('Name: Jordan Rivera')
    expect(src.text).toContain('Senior Product Manager, Monetization at Northwind Labs')
    const { profile } = await readLinkedIn(rt, PROFILE_URL, { pause: none })
    const drafts = linkedInDrafts(profile)
    expect(drafts.map((d) => d.kind)).toEqual([
      'person',
      'position',
      'position',
      'position',
      'education',
      'education',
      'credential',
      'credential',
      'skill',
      'skill',
      'skill'
    ])
    for (const d of drafts) expect(quoteInSource(d.prov.quote, src.text), d.prov.quote).toBe(true)
  })

  it('waits the same one second between reads by default, never a random time', async () => {
    vi.useFakeTimers()
    const random = vi.spyOn(Math, 'random')
    try {
      const rt = linkedInRuntime()
      const times: number[] = []
      const { readPage, readTree } = rt.browser
      rt.browser.readPage = async (u) => (times.push(Date.now()), readPage(u))
      rt.browser.readTree = async (u) => (times.push(Date.now()), readTree(u))
      const done = readLinkedIn(rt, PROFILE_URL)
      await vi.advanceTimersByTimeAsync(60_000)
      await done
      const gaps = times.slice(1).map((t, i) => t - times[i])
      expect(gaps).toEqual(Array(6).fill(1000))
      expect(random).not.toHaveBeenCalled()
    } finally {
      random.mockRestore()
      vi.useRealTimers()
    }
  })

  it("refuses someone else's profile after its first page, reads nothing more, and says why", async () => {
    const rt = linkedInRuntime({ pages: { [PROFILE_URL]: pages.stranger } })
    const err = await readLinkedIn(rt, PROFILE_URL, { pause: none }).catch((e) => e)
    expect(err).toBeInstanceOf(LinkedInReadError)
    expect(err.message).toBe(
      "That isn't your own LinkedIn profile, so CareerOS didn't read it. It reads only your own: open LinkedIn in the Claude app's browser signed in as yourself, then add the link to your profile."
    )
    expect(rt.reads).toEqual([`text ${PROFILE_URL}`])
  })

  it('stops with the sign-in message when LinkedIn shows a sign-in page', async () => {
    const rt = linkedInRuntime({ pages: { [PROFILE_URL]: pages.signin } })
    const err = await readLinkedIn(rt, PROFILE_URL, { pause: none }).catch((e) => e)
    expect(err).toBeInstanceOf(SignInError)
    expect(err.message).toBe("Sign in to LinkedIn in the Claude app's browser, then try again.")
    expect(SIGN_IN_MESSAGE).toBe(err.message)
    expect(rt.reads).toEqual([`text ${PROFILE_URL}`])
  })

  it('stops when a detail page turns into a sign-in page', async () => {
    const rt = linkedInRuntime({
      trees: { [D('experience')]: 'region "Primary content" [ref_1]' },
      pages: { [D('experience')]: pages.signin }
    })
    await expect(readLinkedIn(rt, PROFILE_URL, { pause: none })).rejects.toBeInstanceOf(SignInError)
  })

  it('says a page that is not a profile could not be opened', async () => {
    const rt = linkedInRuntime({
      pages: {
        [PROFILE_URL]:
          'Title: Page not found | LinkedIn\nURL: https://www.linkedin.com/in/x/\n---\nThis page doesn’t exist'
      }
    })
    await expect(readLinkedIn(rt, PROFILE_URL, { pause: none })).rejects.toThrow(/Couldn't open that LinkedIn profile/)
  })

  it('keeps the rest when one detail page cannot be read, and says which', async () => {
    const rt = linkedInRuntime()
    const { readTree } = rt.browser
    rt.browser.readTree = async (u) => {
      if (u === D('skills')) throw new Error('the page did not load')
      return readTree(u)
    }
    const { profile, warnings } = await readLinkedIn(rt, PROFILE_URL, { pause: none })
    expect(warnings).toEqual(['skills: the page did not load'])
    expect(profile.skills).toEqual([])
    expect(profile.experience).toHaveLength(3)
    expect(profile.certifications).toHaveLength(2)
  })

  it('treats a section LinkedIn says is empty as empty, not as a failure', async () => {
    const nothing = (s: string) => `Title: x | LinkedIn\nURL: ${D(s)}\n---\nNothing to see for now`
    const rt = linkedInRuntime({
      trees: {
        [D('certifications')]:
          'region "Primary content" [ref_1]\n button "Navigate back to profile main screen" [ref_2]\n generic "Licenses & certifications" [ref_3]\n link "Add a certification" [ref_4] href="https://www.linkedin.com/in/jordan-rivera-demo/details/certifications/edit/forms/new/"'
      },
      pages: { [D('certifications')]: nothing('certifications') }
    })
    const { profile, warnings } = await readLinkedIn(rt, PROFILE_URL, { pause: none })
    expect(profile.certifications).toEqual([])
    expect(warnings).toEqual([])
  })

  it('stops between page reads when cancelled, and reads nothing more', async () => {
    const rt = linkedInRuntime()
    const ctl = new AbortController()
    const err = await readLinkedIn(rt, PROFILE_URL, {
      signal: ctl.signal,
      pause: async () => {
        ctl.abort()
      },
      onProgress: () => {}
    }).catch((e) => e)
    expect(err).toBeInstanceOf(Stopped)
    expect(rt.reads).toEqual([`text ${PROFILE_URL}`])
  })

  it('cancels during the default wait', async () => {
    vi.useFakeTimers()
    try {
      const rt = linkedInRuntime()
      const ctl = new AbortController()
      const p = readLinkedIn(rt, PROFILE_URL, { signal: ctl.signal }).catch((e) => e)
      await vi.advanceTimersByTimeAsync(100)
      ctl.abort()
      expect(await p).toBeInstanceOf(Stopped)
      expect(rt.reads).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('refuses a link that is not a LinkedIn profile before reading anything', async () => {
    const rt = linkedInRuntime()
    await expect(readLinkedIn(rt, 'https://example.test/in/jordan', { pause: none })).rejects.toThrow('not-linkedin')
    expect(rt.reads).toEqual([])
  })

  it('says the browser is unavailable when the runtime has none', async () => {
    await expect(readLinkedIn(localRuntime(), PROFILE_URL, { pause: none })).rejects.toThrow('browser-unavailable')
  })
})

describe('the reader only reads', () => {
  const here = join(__dirname)
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n)
      return statSync(p).isDirectory() ? files(p) : [p]
    })

  // The words are built from pieces so that this file does not itself contain them.
  const WORDS = [
    ['comp', 'uter'],
    ['form', '_input'],
    ['osas', 'cript'],
    ['call', 'Tool'],
    ['Math.ran', 'dom']
  ].map((w) => w.join(''))

  it('nothing under features/linkedin names a click, form or script tool, or varies its timing', () => {
    const list = files(here)
    expect(list.length).toBeGreaterThan(10)
    const bad: string[] = []
    for (const p of list) {
      const s = readFileSync(p, 'utf8')
      for (const word of WORDS) if (s.includes(word)) bad.push(`${p}: ${word}`)
    }
    expect(bad).toEqual([])
  })

  it('the capabilities file still lists only navigate, get_page_text and read_page', () => {
    const caps = JSON.parse(readFileSync(join(__dirname, '../../runtime/capabilities.json'), 'utf8'))
    expect(caps.mcp.servers).toEqual([
      { server: 'host:claude_browser', tools: ['navigate', 'get_page_text', 'read_page'] }
    ])
  })
})
