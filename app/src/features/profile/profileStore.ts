import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import { addSourceAndRead, applyDrafts } from '../../ai/tasks/readResume'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Achievement, CareerBreak, Id, Rec, Review, Source } from '../../model/types'
import type { BreakFields } from '../../domain/breaks'
import { CAPABILITIES } from '../../workflows/capabilities'
import type { Runtime } from '../../runtime/types'
import { eachLogged, factDone, logActivity } from '../../state/activity'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, LINK_FAILED, READING, READING_LINKEDIN, SAVE_FAILED, STEP_FAILED } from '../messages'
import { announceStep } from '../../ui'
import { extractText } from '../../ingest/extractText'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { MAX_ALIASES, fieldsOf, hasAliases, lineOf, nameOf, type Kind, type Values } from './recordFields'
import { checkBridge, checkPlainTitle } from '../../honesty/bridge'
import { foldName } from '../../honesty/text'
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
  READ_DONE,
  THAT_PAGE,
  TOO_LONG,
  TYPED_SOURCE,
  UNSUPPORTED_FILE,
  YOUR_LINKEDIN,
  BREAK_END_BAD,
  BREAK_START_BAD,
  SPELLING_FULL,
  SPELLING_SAME,
  SPELLING_TWICE,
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
  /** Saves the other spellings of a record's name (PRD 6.5): null when saved, otherwise why not, in words. */
  setAliases(id: Id, aliases: string[]): Promise<string | null>
  /** Puts records back to the review they had (undo, or bringing back a rejected record). */
  restore(prev: { id: Id; review: Review }[]): Promise<boolean>
  save(kind: Kind, values: Values, id?: Id): Promise<boolean>
  /**
   * Adds a credential the person typed (the Credential card's form): its quote is the name, in their exact words.
   * The new record's id when saved, or null.
   */
  addCredential(values: Values): Promise<Id | null>
  setHandOpen(open: boolean): void
  /** The career breaks the person added (PRD 6.5). */
  breaks: CareerBreak[]
  /** Adds a career break, or changes one with `id`: null when saved, else why not. */
  saveBreak(fields: BreakFields, id?: Id): Promise<string | null>
  /** Removes a career break; the removed one, for Undo, or null. */
  removeBreak(id: Id): Promise<CareerBreak | null>
  putBackBreak(b: CareerBreak): Promise<boolean>
}

/** A career break as the form holds it. */
export type { BreakFields }

/**
 * `quiet`: the read says nothing to screen readers itself, for a screen that already says the step and what was
 * found (a conversation's status line and its live log).
 */
export function createProfileStore(
  repo: Repo,
  rt: Runtime,
  opts: { pause?: () => Promise<void>; quiet?: boolean } = {}
) {
  let running: AbortController | null = null
  return createStore<ProfileState>()((set, get) => {
    const refresh = async () => {
      const [records, sources, breaks] = await Promise.all([
        repo.records.all(),
        repo.sources.all(),
        repo.careerBreaks.all()
      ])
      set({ records, sources, breaks, loaded: true, loadError: false })
    }

    async function typedSource(line: string): Promise<Source> {
      const found = (await repo.sources.all()).find((s) => s.kind === 'typed')
      const now = new Date().toISOString()
      const src: Source = found ?? { id: newId('src'), kind: 'typed', name: TYPED_SOURCE, text: '', addedAt: now }
      if (!src.text.includes(line)) src.text = src.text ? `${src.text}\n${line}` : line
      await repo.sources.put(src)
      return src
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    // Runs a write. On failure the screen is re-read so it matches what is stored.
    const write = (fn: () => Promise<unknown>) => runSave(ctx, fn)

    // A read says when it starts and, once, what it found or that it did not finish. LinkedIn's section-by-section
    // progress is only shown, so a screen reader is not told every step.
    const said = (start: string, run: () => Promise<boolean>) =>
      opts.quiet ? run() : announceStep({ start, done: () => get().summary ?? READ_DONE, failed: STEP_FAILED }, run)

    // Claude's errors become a notice, and the hand form opens so the person can add it themselves.
    function aiError(e: unknown): boolean {
      if (!(e instanceof AiError)) return false
      const text = aiNotice(e.code)
      if (text) set({ notice: { tone: 'error', text }, handOpen: true })
      return true
    }

    function read(name: string, text: string): Promise<boolean> {
      const source: Source = { id: newId('src'), kind: 'resume', name, text, addedAt: new Date().toISOString() }
      return said(READING, () =>
        runSave(
          ctx,
          async () => {
            const digest = await addSourceAndRead(repo, rt, source)
            set({ summary: describeRead(name, digest), dropped: digest.dropped + digest.fields, leftOut: digest.left })
          },
          { start: { notice: null, summary: null, dropped: 0, leftOut: [] }, handle: aiError }
        )
      )
    }

    // Runs a read that begins with a page: fetch it, then save and read it. Page errors and save errors say different things.
    async function readFromLink(
      fetch: () => Promise<Source | null>,
      finish: (source: Source) => Promise<string>,
      unavailable: string = LINK_NEEDS_APP,
      start: string = READING
    ): Promise<boolean> {
      return said(start, () =>
        runSave(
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
        LINKEDIN_NEEDS_APP,
        READING_LINKEDIN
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
        write(() =>
          eachLogged(
            repo,
            ids,
            (id) => repo.setReview(id, 'confirmed'),
            (id) => factDone('fact-confirmed', id)
          )
        ),
      reject: (id) =>
        write(async () => {
          await repo.setReview(id, 'rejected' as Review)
          await logActivity(repo, factDone('fact-rejected', id))
        }),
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
          await logActivity(repo, factDone('fact-confirmed', rec.id))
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
      async setAliases(rid, aliases) {
        const rec = await repo.records.get(rid)
        if (!rec || !hasAliases(rec)) return PROBLEM_WORDS['unknown-record']
        const kept: string[] = []
        for (const a of aliases) {
          const t = a.replace(/\s+/g, ' ').trim()
          if (!t) continue
          // Compared as the name check compares names: "Nestle" is already how "Nestlé" is written.
          if (foldName(t) === foldName(nameOf(rec))) return SPELLING_SAME
          if (kept.some((k) => foldName(k) === foldName(t))) return SPELLING_TWICE
          kept.push(t)
        }
        if (kept.length > MAX_ALIASES) return SPELLING_FULL
        const { aliases: _old, ...rest } = rec
        void _old
        const ok = await write(() =>
          repo.records.put({
            ...rest,
            ...(kept.length ? { aliases: kept } : {}),
            updatedAt: new Date().toISOString()
          } as Rec)
        )
        return ok ? null : SAVE_FAILED
      },
      restore: (prev) =>
        write(() =>
          eachLogged(
            repo,
            prev,
            (p) => repo.setReview(p.id, p.review),
            (p) => ({ kind: 'undo', ref: { collection: 'records', id: p.id }, to: p.review })
          )
        ),
      save: (kind, values, id) =>
        write(async () => {
          const fields = fieldsOf(kind, values)
          const line = lineOf(kind, values)
          const src = await typedSource(line)
          const old = id ? await repo.records.get(id) : null
          // The rev of the fact as the screen showed it: if another window saved it since, this is a conflict.
          const shown = id ? get().records.find((r) => r.id === id) : undefined
          const rec = {
            ...fields,
            kind,
            id: id ?? newId('rec'),
            updatedAt: new Date().toISOString(),
            prov: { sourceId: src.id, quote: line, review: 'confirmed' as const },
            ...(shown?.rev !== undefined ? { rev: shown.rev } : {})
          } as unknown as Rec
          // Other spellings are kept apart from the typed fields, so an edit keeps them.
          if (old && hasAliases(old) && old.aliases?.length && old.kind === kind)
            (rec as Rec & { aliases?: string[] }).aliases = old.aliases
          if (kind === 'achievement') {
            const a = rec as Achievement
            if (values.positionId) a.positionId = values.positionId
            const had = old?.kind === 'achievement' ? old.numbers : []
            a.numbers = had.filter((n) => a.text.toLowerCase().includes(n.toLowerCase()))
          }
          await repo.records.put(rec)
          // A fact typed by hand is confirmed as it is saved; a change to one is an edit.
          await logActivity(repo, factDone(id ? 'fact-edited' : 'fact-confirmed', rec.id))
          set({ handOpen: false })
        }),
      async addCredential(values) {
        const fields = fieldsOf('credential', values)
        const name = fields.name
        if (!name) return null
        const id = newId('rec')
        const ok = await write(async () => {
          const src = await typedSource(name)
          const rec = {
            ...fields,
            kind: 'credential',
            id,
            updatedAt: new Date().toISOString(),
            prov: { sourceId: src.id, quote: name, review: 'confirmed' as const }
          } as unknown as Rec
          await repo.records.put(rec)
          await logActivity(repo, factDone('fact-confirmed', id))
        })
        return ok ? id : null
      },
      setHandOpen: (handOpen) => set({ handOpen }),
      breaks: [],
      async saveBreak(f, bid) {
        const checked = CAPABILITIES.proposeCareerBreak.run(f)
        if (!checked.ok) return checked.bad === 'start' ? BREAK_START_BAD : BREAK_END_BAD
        const at = new Date().toISOString()
        const had = bid ? get().breaks.find((b) => b.id === bid) : undefined
        const b: CareerBreak = {
          id: had?.id ?? newId('brk'),
          ...checked.fields,
          addedAt: had?.addedAt ?? at,
          updatedAt: at,
          ...(had?.rev !== undefined ? { rev: had.rev } : {})
        }
        // The breaks are read again after the save, with their new rev.
        const ok = await write(() => repo.careerBreaks.put(b))
        return ok ? null : SAVE_FAILED
      },
      async removeBreak(bid) {
        const had = get().breaks.find((b) => b.id === bid)
        if (!had) return null
        const ok = await write(() => repo.careerBreaks.remove(bid))
        if (ok) set({ breaks: get().breaks.filter((b) => b.id !== bid) })
        return ok ? had : null
      },
      putBackBreak: (b) => write(() => repo.careerBreaks.put(b))
    }
  })
}
