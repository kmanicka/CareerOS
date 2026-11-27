import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import { addSourceAndRead, applyDrafts } from '../../ai/tasks/readResume'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Achievement, Id, Rec, Review, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { LINK_FAILED, SAVE_FAILED } from '../messages'
import { extractText } from '../../ingest/extractText'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { fieldsOf, lineOf, type Kind, type Values } from './recordFields'
import {
  LINKEDIN_NEEDS_APP,
  LINK_NEEDS_APP,
  PageTextError,
  addLinkSource,
  checkLink,
  pageSource,
  readPageSource
} from '../links'
import {
  LinkedInReadError,
  SIGN_IN_MESSAGE,
  SignInError,
  Stopped,
  linkedInDrafts,
  linkedInSource,
  readLinkedIn,
  saveSnapshot,
  snapshotFrom
} from '../linkedin'

export { MAX_CHARS, MIN_CHARS }
export const COULD_NOT_READ = "We couldn't read text from this file"
export const NO_READER =
  "CareerOS couldn't load what it needs to read this file. Check your connection and try again, or paste the text instead."
export { LINK_FAILED, SAVE_FAILED }
export const TOO_LONG = "That's too long to read in one go. Paste a shorter section."
export const LINKEDIN_MAY_BE_PARTIAL = 'LinkedIn may not show everything at once. Check your positions.'

export interface Notice {
  tone: 'info' | 'error'
  text: string
}
export interface ProfileState {
  records: Rec[]
  sources: Source[]
  loaded: boolean
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  busy: boolean
  notice: Notice | null
  summary: string | null
  /** How many of Claude's suggestions the last read left out because their words were not in the source. */
  dropped: number
  /** Plain words about a read that is under way, such as "Reading experience…". */
  progress: string | null
  saveError: string | null
  handOpen: boolean
  load(): Promise<void>
  addFile(file: File): Promise<boolean>
  addText(text: string): Promise<boolean>
  addLink(url: string): Promise<boolean>
  addPage(text: string): Promise<boolean>
  cancelImport(): void
  confirm(ids: Id[]): Promise<boolean>
  reject(id: Id): Promise<boolean>
  save(kind: Kind, values: Values, id?: Id): Promise<boolean>
  dismissSaveError(): void
  setHandOpen(open: boolean): void
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeRead(
  name: string,
  d: { added: number; dropped: number; skipped: number; fields?: number },
  where = 'your resume'
): string {
  const parts = [`Added ${plural(d.added, 'record', 'records')} from ${name}. Check each one and confirm it.`]
  if (d.dropped)
    parts.push(
      `${d.dropped} ${d.dropped === 1 ? 'was' : 'were'} left out because ${d.dropped === 1 ? 'its' : 'their'} words aren't in ${where}.`
    )
  if (d.fields)
    parts.push(
      `${plural(d.fields, 'detail was', 'details were')} left out because ${d.fields === 1 ? 'its' : 'their'} words aren't in ${where}.`
    )
  if (d.skipped)
    parts.push(
      `${d.skipped} ${d.skipped === 1 ? 'was' : 'were'} already in your profile or ${d.skipped === 1 ? 'one' : 'ones'} you rejected.`
    )
  return parts.join(' ')
}

export type ProfileStore = ReturnType<typeof createProfileStore>

export function createProfileStore(repo: Repo, rt: Runtime, opts: { pause?: () => Promise<void> } = {}) {
  let running: AbortController | null = null
  return createStore<ProfileState>()((set, _get) => {
    const refresh = async () => {
      const [records, sources] = await Promise.all([repo.records.all(), repo.sources.all()])
      set({ records, sources, loaded: true, loadError: false })
    }

    async function typedSource(line: string): Promise<Source> {
      const found = (await repo.sources.all()).find((s) => s.kind === 'typed')
      const now = new Date().toISOString()
      const src: Source = found ?? { id: newId('src'), kind: 'typed', name: 'Typed by you', text: '', addedAt: now }
      if (!src.text.includes(line)) src.text = src.text ? `${src.text}\n${line}` : line
      await repo.sources.put(src)
      return src
    }

    // Runs a write. On failure the screen is re-read so it matches what is stored.
    async function write(fn: () => Promise<void>): Promise<boolean> {
      set({ busy: true })
      try {
        await fn()
        set({ saveError: null })
        return true
      } catch {
        set({ saveError: SAVE_FAILED })
        return false
      } finally {
        try {
          await refresh()
        } catch {
          /* the banner already says it did not save */
        }
        set({ busy: false })
      }
    }

    async function read(name: string, text: string): Promise<boolean> {
      set({ busy: true, notice: null, summary: null, dropped: 0 })
      const source: Source = { id: newId('src'), kind: 'resume', name, text, addedAt: new Date().toISOString() }
      let ok = false
      try {
        const digest = await addSourceAndRead(repo, rt, source)
        set({ summary: describeRead(name, digest), dropped: digest.dropped + digest.fields, saveError: null })
        ok = true
      } catch (e) {
        if (e instanceof AiError) {
          const text = aiNotice(e.code)
          if (text) set({ notice: { tone: 'error', text }, handOpen: true })
        } else set({ saveError: SAVE_FAILED })
      } finally {
        try {
          await refresh()
        } catch {
          /* nothing more to do */
        }
        set({ busy: false })
      }
      return ok
    }

    // Runs a read that begins with a page: fetch it, then save and read it. Page errors and save errors say different things.
    async function readFromLink(
      fetch: () => Promise<Source | null>,
      finish: (source: Source) => Promise<string>,
      unavailable: string = LINK_NEEDS_APP
    ): Promise<boolean> {
      set({ busy: true, notice: null, summary: null, dropped: 0 })
      let ok = false
      try {
        let source: Source | null
        try {
          source = await fetch()
        } catch (e) {
          const msg = e instanceof Error ? e.message : ''
          const text =
            e instanceof SignInError
              ? SIGN_IN_MESSAGE
              : msg === 'browser-unavailable'
                ? unavailable
                : e instanceof Stopped
                  ? 'Stopped. Nothing was added.'
                  : e instanceof PageTextError
                    ? e.message
                    : e instanceof LinkedInReadError
                      ? msg
                      : LINK_FAILED
          set({ notice: { tone: e instanceof Stopped ? 'info' : 'error', text } })
          return false
        }
        if (!source) return false
        try {
          set({ summary: await finish(source), saveError: null })
          ok = true
        } catch (e) {
          if (e instanceof AiError) {
            const text = aiNotice(e.code)
            if (text) set({ notice: { tone: 'error', text }, handOpen: true })
          } else set({ saveError: SAVE_FAILED })
        }
      } finally {
        running = null
        try {
          await refresh()
        } catch {
          /* nothing more to do */
        }
        set({ busy: false, progress: null })
      }
      return ok
    }

    async function readLinkedInProfile(vanityUrl: string): Promise<boolean> {
      const ctl = new AbortController()
      running = ctl
      set({ progress: 'Reading your LinkedIn profile…' })
      let warnings: string[] = []
      let profile: Awaited<ReturnType<typeof readLinkedIn>>['profile'] | null = null
      return readFromLink(
        async () => {
          const r = await readLinkedIn(rt, vanityUrl, {
            signal: ctl.signal,
            pause: opts.pause,
            onProgress: (t) => set({ progress: t })
          })
          profile = r.profile
          warnings = r.warnings
          return linkedInSource(r.profile)
        },
        async (source) => {
          await repo.sources.put(source)
          const digest = await applyDrafts(repo, source, linkedInDrafts(profile!))
          set({ dropped: digest.dropped + digest.fields })
          // What LinkedIn shows now, kept so edits can be written against it. The records are read again so each position finds its record.
          await saveSnapshot(repo, snapshotFrom(profile!, await repo.records.all(), source.id))
          const note = warnings.length
            ? ` Some parts could not be read: ${warnings.map((w) => w.split(':')[0]).join(', ')}.`
            : ''
          return `${describeRead('your LinkedIn profile', digest, 'your LinkedIn profile')}${note} ${LINKEDIN_MAY_BE_PARTIAL}`
        },
        LINKEDIN_NEEDS_APP
      )
    }

    return {
      records: [],
      sources: [],
      loaded: false,
      loadError: false,
      busy: false,
      notice: null,
      summary: null,
      dropped: 0,
      progress: null,
      saveError: null,
      handOpen: false,
      async load() {
        try {
          await refresh()
        } catch {
          set({ loadError: true })
        }
      },
      async addFile(file) {
        set({ busy: true, notice: null, summary: null })
        let r: Awaited<ReturnType<typeof extractText>>
        try {
          r = await extractText(file)
        } catch {
          r = { ok: false, reason: 'no-text' } as Awaited<ReturnType<typeof extractText>>
        } finally {
          set({ busy: false })
        }
        if (!r.ok) {
          const text =
            r.reason === 'no-reader'
              ? NO_READER
              : r.reason === 'unsupported'
                ? `${COULD_NOT_READ}. We read PDF, Word (.docx) and text files. Paste the text below instead.`
                : r.reason === 'too-large'
                  ? TOO_LONG
                  : `${COULD_NOT_READ}. If it is a scan, paste the text below instead.`
          set({ notice: { tone: 'error', text } })
          return false
        }
        return read(file.name, r.text)
      },
      async addText(text) {
        if (text.length > MAX_CHARS) {
          set({ notice: { tone: 'error', text: TOO_LONG }, summary: null })
          return false
        }
        if (text.trim().length < MIN_CHARS) {
          set({
            notice: {
              tone: 'error',
              text: `${COULD_NOT_READ}. Paste the whole resume: it needs at least ${MIN_CHARS} characters.`
            },
            summary: null
          })
          return false
        }
        return read('Pasted resume', text)
      },
      async addLink(input) {
        const link = checkLink(input)
        if (!link.ok) {
          set({ notice: { tone: 'error', text: link.text }, summary: null })
          return false
        }
        if (!(await rt.browser.available())) {
          set({ notice: { tone: 'error', text: link.linkedin ? LINKEDIN_NEEDS_APP : LINK_NEEDS_APP }, summary: null })
          return false
        }
        if (link.linkedin) return readLinkedInProfile(link.linkedin.url)
        return readFromLink(
          () => readPageSource(rt, link.url, link.host),
          async (source) => {
            const digest = await addLinkSource(repo, rt, source)
            set({ dropped: digest.dropped + digest.fields })
            return describeRead(source.name, digest, 'that page')
          }
        )
      },
      async addPage(text) {
        let source: Source
        try {
          source = pageSource(text, 'Pasted page')
        } catch (e) {
          if (!(e instanceof PageTextError)) throw e
          set({ notice: { tone: 'error', text: e.message }, summary: null })
          return false
        }
        return readFromLink(
          async () => source,
          async (src) => {
            const digest = await addLinkSource(repo, rt, src)
            set({ dropped: digest.dropped + digest.fields })
            return describeRead(src.name, digest, 'that page')
          }
        )
      },
      cancelImport: () => running?.abort(),
      confirm: (ids) =>
        write(async () => {
          for (const id of ids) await repo.setReview(id, 'confirmed')
        }),
      reject: (id) => write(() => repo.setReview(id, 'rejected' as Review)),
      dismissSaveError: () => set({ saveError: null }),
      save: (kind, values, id) =>
        write(async () => {
          const fields = fieldsOf(kind, values)
          const line = lineOf(kind, values)
          const src = await typedSource(line)
          const old = id ? await repo.records.get(id) : null
          const rec = {
            ...fields,
            kind,
            id: id ?? newId('rec'),
            updatedAt: new Date().toISOString(),
            prov: { sourceId: src.id, quote: line, review: 'confirmed' as const }
          } as unknown as Rec
          if (kind === 'achievement') {
            const a = rec as Achievement
            if (values.positionId) a.positionId = values.positionId
            const had = old?.kind === 'achievement' ? old.numbers : []
            a.numbers = had.filter((n) => a.text.toLowerCase().includes(n.toLowerCase()))
          }
          await repo.records.put(rec)
          set({ handOpen: false })
        }),
      setHandOpen: (handOpen) => set({ handOpen })
    }
  })
}
