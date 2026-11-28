import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import { addSourceAndRead, applyDrafts } from '../../ai/tasks/readResume'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Achievement, Id, Rec, Review, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { LINK_FAILED, READING_LINKEDIN, SAVE_FAILED } from '../messages'
import { extractText } from '../../ingest/extractText'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { fieldsOf, lineOf, type Kind, type Values } from './recordFields'
import { checkBridge, checkPlainTitle } from '../../honesty/bridge'
import { PROBLEM_WORDS, wordsFor } from '../../export/resumeModel'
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

import {
  LINKEDIN_MAY_BE_PARTIAL,
  NO_READER,
  PASTED_PAGE,
  PASTED_RESUME,
  SCANNED_FILE,
  STOPPED,
  THAT_PAGE,
  TOO_LONG,
  TYPED_SOURCE,
  UNSUPPORTED_FILE,
  YOUR_LINKEDIN,
  describeRead,
  resumeTooShort,
  someNotRead
} from './copy'

export interface Notice {
  tone: 'info' | 'error'
  text: string
}
export interface ProfileState extends AsyncSlice<Notice | null> {
  records: Rec[]
  sources: Source[]
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  summary: string | null
  /** What the last read left out, in a few words each (see Digest.left). */
  leftOut: string[]
  /** How many of Claude's suggestions the last read left out because their words were not in the source. */
  dropped: number
  /** Plain words about a read that is under way, such as "Reading experience…". */
  progress: string | null
  handOpen: boolean
  load(): Promise<void>
  addFile(file: File): Promise<boolean>
  addText(text: string): Promise<boolean>
  addLink(url: string): Promise<boolean>
  addPage(text: string): Promise<boolean>
  cancelImport(): void
  confirm(ids: Id[]): Promise<boolean>
  reject(id: Id): Promise<boolean>
  /** Saves "your words" for a fact: null when saved, otherwise why not, in words (see honesty/bridge.ts). */
  bridge(originalId: Id, text: string): Promise<string | null>
  /** Saves a plain-words title beside a position's real title; empty text removes it. Null when saved, otherwise why not. */
  plainTitle(positionId: Id, text: string): Promise<string | null>
  /** Puts records back to the review they had (undo, or bringing back a rejected record). */
  restore(prev: { id: Id; review: Review }[]): Promise<boolean>
  save(kind: Kind, values: Values, id?: Id): Promise<boolean>
  setHandOpen(open: boolean): void
}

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
      const src: Source = found ?? { id: newId('src'), kind: 'typed', name: TYPED_SOURCE, text: '', addedAt: now }
      if (!src.text.includes(line)) src.text = src.text ? `${src.text}\n${line}` : line
      await repo.sources.put(src)
      return src
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED }
    // Runs a write. On failure the screen is re-read so it matches what is stored.
    const write = (fn: () => Promise<void>) => runSave(ctx, fn)

    // Claude's errors become a notice, and the hand form opens so the person can add it themselves.
    function aiError(e: unknown): boolean {
      if (!(e instanceof AiError)) return false
      const text = aiNotice(e.code)
      if (text) set({ notice: { tone: 'error', text }, handOpen: true })
      return true
    }

    function read(name: string, text: string): Promise<boolean> {
      const source: Source = { id: newId('src'), kind: 'resume', name, text, addedAt: new Date().toISOString() }
      return runSave(
        ctx,
        async () => {
          const digest = await addSourceAndRead(repo, rt, source)
          set({ summary: describeRead(name, digest), dropped: digest.dropped + digest.fields, leftOut: digest.left })
        },
        { start: { notice: null, summary: null, dropped: 0, leftOut: [] }, handle: aiError }
      )
    }

    // Runs a read that begins with a page: fetch it, then save and read it. Page errors and save errors say different things.
    async function readFromLink(
      fetch: () => Promise<Source | null>,
      finish: (source: Source) => Promise<string>,
      unavailable: string = LINK_NEEDS_APP
    ): Promise<boolean> {
      return runSave(
        ctx,
        async () => {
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
                      ? STOPPED
                      : e instanceof PageTextError
                        ? e.message
                        : e instanceof LinkedInReadError
                          ? msg
                          : LINK_FAILED
              set({ notice: { tone: e instanceof Stopped ? 'info' : 'error', text } })
              return false
            }
            if (!source) return false
            set({ summary: await finish(source) })
          } finally {
            running = null
          }
        },
        { start: { notice: null, summary: null, dropped: 0, leftOut: [] }, end: { progress: null }, handle: aiError }
      )
    }

    async function readLinkedInProfile(vanityUrl: string): Promise<boolean> {
      const ctl = new AbortController()
      running = ctl
      set({ progress: READING_LINKEDIN })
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
          set({ dropped: digest.dropped + digest.fields, leftOut: digest.left })
          // What LinkedIn shows now, kept so edits can be written against it. The records are read again so each position finds its record.
          await saveSnapshot(repo, snapshotFrom(profile!, await repo.records.all(), source.id))
          const note = warnings.length ? someNotRead(warnings.map((w) => w.split(':')[0]).join(', ')) : ''
          return `${describeRead(YOUR_LINKEDIN, digest, YOUR_LINKEDIN)}${note} ${LINKEDIN_MAY_BE_PARTIAL}`
        },
        LINKEDIN_NEEDS_APP
      )
    }

    return {
      ...asyncSlice(set),
      records: [],
      sources: [],
      loadError: false,
      summary: null,
      leftOut: [],
      dropped: 0,
      progress: null,
      handOpen: false,
      load: withLoad(ctx),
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
                ? UNSUPPORTED_FILE
                : r.reason === 'too-large'
                  ? TOO_LONG
                  : SCANNED_FILE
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
            notice: { tone: 'error', text: resumeTooShort(MIN_CHARS) },
            summary: null
          })
          return false
        }
        return read(PASTED_RESUME, text)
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
            set({ dropped: digest.dropped + digest.fields, leftOut: digest.left })
            return describeRead(source.name, digest, THAT_PAGE)
          }
        )
      },
      async addPage(text) {
        let source: Source
        try {
          source = pageSource(text, PASTED_PAGE)
        } catch (e) {
          if (!(e instanceof PageTextError)) throw e
          set({ notice: { tone: 'error', text: e.message }, summary: null })
          return false
        }
        return readFromLink(
          async () => source,
          async (src) => {
            const digest = await addLinkSource(repo, rt, src)
            set({ dropped: digest.dropped + digest.fields, leftOut: digest.left })
            return describeRead(src.name, digest, THAT_PAGE)
          }
        )
      },
      cancelImport: () => running?.abort(),
      confirm: (ids) =>
        write(async () => {
          for (const id of ids) await repo.setReview(id, 'confirmed')
        }),
      reject: (id) => write(() => repo.setReview(id, 'rejected' as Review)),
      async bridge(originalId, text) {
        const line = text.replace(/\s+/g, ' ').trim()
        const records = await repo.records.all()
        const byId = new Map(records.map((r) => [r.id, r]))
        const original = byId.get(originalId)
        if (!original || original.prov.review === 'rejected') return PROBLEM_WORDS['unknown-record']
        if (!line) return PROBLEM_WORDS.empty
        const bad = checkBridge(line, original, byId)
        if (bad) return wordsFor(bad.problem, bad.term)
        const ok = await write(async () => {
          const src = await typedSource(line)
          const positionId =
            original.kind === 'position'
              ? original.id
              : original.kind === 'achievement'
                ? original.positionId
                : undefined
          const rec: Achievement = {
            id: newId('rec'),
            kind: 'achievement',
            text: line,
            numbers: [],
            bridgeOf: original.id,
            ...(positionId ? { positionId } : {}),
            updatedAt: new Date().toISOString(),
            prov: { sourceId: src.id, quote: line, review: 'confirmed' }
          }
          await repo.records.put(rec)
        })
        return ok ? null : SAVE_FAILED
      },
      async plainTitle(positionId, text) {
        const line = text.replace(/\s+/g, ' ').trim()
        const records = await repo.records.all()
        const byId = new Map(records.map((r) => [r.id, r]))
        const pos = byId.get(positionId)
        if (!pos || pos.kind !== 'position') return PROBLEM_WORDS['unknown-record']
        const bad = line ? checkPlainTitle(line, pos, byId) : undefined
        if (bad) return wordsFor(bad.problem, bad.term)
        const ok = await write(async () => {
          const { plainTitle: _old, ...rest } = pos
          void _old
          await repo.records.put({
            ...rest,
            ...(line ? { plainTitle: line } : {}),
            updatedAt: new Date().toISOString()
          })
        })
        return ok ? null : SAVE_FAILED
      },
      restore: (prev) =>
        write(async () => {
          for (const p of prev) await repo.setReview(p.id, p.review)
        }),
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
