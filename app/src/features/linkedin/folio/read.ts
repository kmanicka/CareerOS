// Adapted from Folio (same author), read path only.
/**
 * Reads a person's own LinkedIn profile through the Claude app's browser, and refuses anyone else's, using
 * only the two read calls on Runtime['browser']: readPage (the page's text) and
 * readTree (its accessibility tree). Nothing here clicks, types, fills a form,
 * scrolls or saves, and nothing here writes to LinkedIn.
 *
 * Left out on purpose: everything in Folio's driver that edits a profile, and its
 * scrolling, which needs the browser's click tool.
 */
import type { Runtime } from '../../../runtime/types'
import {
  entriesOf,
  fullText,
  groupInfo,
  parseAbout,
  parseCertification,
  parseEducation,
  parseRole,
  parseTop,
  readPart
} from './parse'
import { pageBody } from '../../../ingest/pageText'
import { TextIndex, pageUrl, parseTree, subtree, type TreeNode } from './tree'
import { emptyProfile, type FolioProfile, type ListSection } from './types'
import {
  LIST_TIMED_OUT,
  NOT_YOUR_PROFILE,
  PROFILE_NOT_OPENED,
  READING_SECTION,
  SIGN_IN_MESSAGE,
  STOPPED
} from '../copy'
import { READING_LINKEDIN } from '../../messages'

const BASE = 'https://www.linkedin.com'

export class SignInError extends Error {
  constructor() {
    super(SIGN_IN_MESSAGE)
    this.name = 'SignInError'
  }
}
/** A problem with the page that the person can act on. Its message is written to be shown. */
export class ReadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReadError'
  }
}
export class Stopped extends Error {
  constructor() {
    super(STOPPED)
    this.name = 'Stopped'
  }
}

export interface ReadOptions {
  /** Waits between two page reads. Defaults to a fixed one second. */
  pause?: () => Promise<void>
  /** Plain-words progress, such as "Reading experience…". */
  onProgress?: (text: string) => void
  signal?: AbortSignal
}

const WALL_URL = /\/(login|authwall|checkpoint|uas\/login|signup)/
const SECTIONS: ListSection[] = ['experience', 'education', 'skills', 'certifications']
const SKILL_LINK = /\/details\/skills\/edit\/forms\/(\d+)/

/**
 * The pages are read one at a time with the same short gap between them, so the import is not a burst of requests.
 * The gap is fixed on purpose: nothing here varies its timing to look like a person.
 */
const PACE_MS = 1000

function steadyPause(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Stopped())
    const done = () => {
      signal?.removeEventListener('abort', stop)
      resolve()
    }
    const t = setTimeout(done, PACE_MS)
    const stop = () => {
      clearTimeout(t)
      reject(new Stopped())
    }
    signal?.addEventListener('abort', stop, { once: true })
  })
}

// LinkedIn shows these only to a profile's owner, signed in: "Add profile section" under the intro, and the Analytics
// box marked "Private to you". Another member's profile shows Connect, Follow or Message instead.
const OWNER_ONLY = /(^|\n)\s*(add profile section|private to you)\s*(\n|$)/i

/** True when the profile page is shown to its owner, so it is the person's own profile. */
function isOwnProfile(body: string): boolean {
  return OWNER_ONLY.test(body)
}

/** True when the text of a page is LinkedIn asking the person to sign in. */
function isSignInWall(text: string): boolean {
  if (WALL_URL.test(pageUrl(text))) return true
  const body = pageBody(text)
  if (/\nContact info\n/i.test(body)) return false
  return /(^|\n)\s*(sign in|join now|log in)\s*(\n|$)/i.test(body.slice(0, 1500))
}

export async function readProfile(
  rt: Runtime,
  vanity: string,
  opts: ReadOptions = {}
): Promise<{ profile: FolioProfile; warnings: string[] }> {
  const pause = opts.pause ?? (() => steadyPause(opts.signal))
  const say = (t: string) => opts.onProgress?.(t)
  let reads = 0
  // Every page read waits first (except the very first) and honours cancel.
  const paced = async <T>(fn: () => Promise<T>): Promise<T> => {
    if (opts.signal?.aborted) throw new Stopped()
    if (reads++ > 0) await pause()
    if (opts.signal?.aborted) throw new Stopped()
    return fn()
  }

  const warnings: string[] = []
  const url = `${BASE}/in/${encodeURIComponent(vanity)}/`
  say(READING_LINKEDIN)
  const page = await paced(() => rt.browser.readPage(url))
  if (isSignInWall(page.text)) throw new SignInError()
  const body = pageBody(page.text)
  if (!/\nContact info\n/i.test(body)) {
    throw new ReadError(PROFILE_NOT_OPENED)
  }
  // Only the person's own profile is read. Anyone else's is refused before any more of it is read, and nothing is saved.
  if (!isOwnProfile(body)) throw new ReadError(NOT_YOUR_PROFILE)
  const profile = emptyProfile(vanity, url)
  const top = parseTop(body)
  const [first, ...rest] = top.name.split(/\s+/)
  profile.intro = { firstName: first || '', lastName: rest.join(' '), headline: top.headline, location: top.location }
  profile.about = parseAbout(body)

  for (const section of SECTIONS) {
    if (opts.signal?.aborted) throw new Stopped()
    say(READING_SECTION[section])
    try {
      const items = await readSection(rt, vanity, section, paced)
      ;(profile as unknown as Record<string, unknown>)[section] = items
    } catch (e) {
      if (e instanceof Stopped || e instanceof SignInError) throw e
      warnings.push(`${section}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { profile, warnings }
}

type Paced = <T>(fn: () => Promise<T>) => Promise<T>

async function readSection(
  rt: Runtime,
  vanity: string,
  section: ListSection,
  paced: Paced
): Promise<Record<string, unknown>[]> {
  const url = `${BASE}/in/${encodeURIComponent(vanity)}/details/${section}/`
  // Descriptions are long and the tree cuts them short, so those two sections also read the page text.
  const needsText = section === 'experience' || section === 'education'
  let nodes: TreeNode[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    nodes = parseTree(await paced(() => rt.browser.readTree(url)))
    if (entryCount(nodes, section) > 0) break
    // Nothing listed: LinkedIn may say so, ask us to sign in, or not have drawn the list yet.
    const text = (await paced(() => rt.browser.readPage(url))).text
    if (isSignInWall(text)) throw new SignInError()
    if (!/\/details\//.test(pageUrl(text)) && pageUrl(text)) return [] // sent elsewhere: nothing in this section
    if (/^(nothing to see for now|.{0,60} hasn.t added .{0,40})$/im.test(pageBody(text).slice(0, 1500))) return []
    if (attempt === 1) {
      if (needsText) throw new Error(LIST_TIMED_OUT)
      return []
    }
  }
  let text = ''
  if (needsText) {
    const res = await paced(() => rt.browser.readPage(url))
    if (isSignInWall(res.text)) throw new SignInError()
    text = pageBody(res.text)
  }
  return parseSection(nodes, new TextIndex(text), section)
}

function entryCount(nodes: TreeNode[], section: ListSection): number {
  if (section === 'skills') return new Set(nodes.map((n) => n.href?.match(SKILL_LINK)?.[1]).filter(Boolean)).size
  return entriesOf(nodes).length
}

/** @internal test seam */
export function parseSection(nodes: TreeNode[], index: TextIndex, section: ListSection): Record<string, any>[] {
  const cursor = { at: 0 }
  if (section === 'skills') {
    const seen = new Set<string>()
    const out: Record<string, any>[] = []
    for (const n of nodes) {
      const id = n.href?.match(SKILL_LINK)?.[1]
      if (!id || n.role !== 'link') continue
      // "Edit Rapid Prototyping skill", or the line before the link's list of uses.
      let name =
        n.name.match(/^edit (.+?)(?: skill)?$/i)?.[1] ||
        subtree(nodes, n).find((x) => x.role === 'generic' && x.name)?.name ||
        ''
      if (!name) {
        for (let k = n.i - 1; k >= 0 && !name; k--) {
          const x = nodes[k]
          if (x.role === 'presentation' || (x.role === 'link' && SKILL_LINK.test(x.href || ''))) break
          if (x.role === 'generic' && x.name && x.depth <= n.depth) name = x.name
        }
      }
      if (!name || seen.has(name.toLowerCase())) continue
      seen.add(name.toLowerCase())
      out.push({ name, editUrl: n.href, remoteId: id })
    }
    return out
  }
  const out: Record<string, any>[] = []
  for (const entry of entriesOf(nodes)) {
    if (section === 'experience') {
      const list = entry.find((n) => n.role === 'list')
      const roles = list ? entry.filter((n) => n.role === 'listitem' && n.i > list.i && n.i < list.end) : []
      if (roles.length) {
        const header = readPart(
          nodes,
          entry.filter((n) => n.i < list!.i)
        )
        const g = groupInfo(header.lines)
        for (const li of roles) {
          const p = readPart(nodes, subtree(nodes, li))
          const r = parseRole(p.lines, g.company)
          if (!r.employmentType) r.employmentType = g.type
          if (!r.location && g.location) r.location = g.location
          if (!r.locationType && g.locationType) r.locationType = g.locationType
          out.push({
            ...r,
            description: fullText(index, p.desc, p.after, cursor),
            editUrl: p.editUrl,
            remoteId: p.remoteId
          })
        }
      } else {
        const p = readPart(nodes, entry)
        out.push({
          ...parseRole(p.lines),
          description: fullText(index, p.desc, p.after, cursor),
          editUrl: p.editUrl,
          remoteId: p.remoteId
        })
      }
    } else if (section === 'education') {
      const p = readPart(nodes, entry)
      out.push({
        ...parseEducation(p.lines),
        description: fullText(index, p.desc, p.after, cursor),
        editUrl: p.editUrl,
        remoteId: p.remoteId
      })
    } else {
      const p = readPart(nodes, entry)
      out.push({
        ...parseCertification(p.lines),
        credentialUrl: p.credentialUrl,
        editUrl: p.editUrl,
        remoteId: p.remoteId
      })
    }
  }
  return out
}
