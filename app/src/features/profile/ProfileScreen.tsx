import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Id, Position, Rec, Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import {
  Banner,
  Button,
  Card,
  Empty,
  Entry,
  EntryList,
  PageHeader,
  Row,
  Rows,
  Segmented,
  focusSoon,
  useToast,
  type FocusTarget
} from '../../ui'
import { labelOf, titleOf } from '../../domain/labels'
import { EditsPanel } from '../linkedin'
import { AnswersPanel } from '../fit'
import { AddSource } from './AddSource'
import { CareerBreaks } from './CareerBreaks'
import { hasAliases, nameOf } from './recordFields'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { RecordEditor } from './RecordEditor'
import { RecordRow } from './RecordRow'
import { bulkConfirmable, reworded } from './review'
import { createProfileStore } from './profileStore'
import type { Kind } from './recordFields'
import {
  ADD_BY_HAND,
  CREDENTIALS,
  EDUCATION,
  EXPERIENCE,
  FILTER,
  FILTER_ALL,
  FILTER_CONFIRMED,
  INTRO,
  LINKS,
  NONE_CONFIRMED,
  NONE_CONFIRMED_HINT,
  NOTHING_WAITING,
  NOTHING_WAITING_HINT,
  NOTHING_YET,
  NOTHING_YET_HINT,
  NOT_TIED,
  NO_FACTS_LEDE,
  PERSON,
  PROFILE,
  SKILLS,
  SHOW_LEFT_OUT,
  SOURCES,
  SOURCE_KINDS,
  BRING_BACK,
  REJECTED_HINT,
  UNDO,
  bringBackLabel,
  confirmedToast,
  factCounts,
  filterUnconfirmed,
  rejectedList,
  rejectedToast,
  addByHandLabel,
  confirmAll,
  confirmAllFromSource,
  rewordedOneByOne,
  sourceFacts,
  NO_SPELLINGS,
  SPELLINGS,
  SPELLINGS_LEDE
} from './copy'
import './profile.css'
import { SaveError } from '../SaveError'

/** Which facts the page shows, for this visit only. */
type Filter = 'all' | 'unconfirmed' | 'confirmed' | 'rejected'

const newestFirst = (a: Position, b: Position) =>
  (b.start ?? '').localeCompare(a.start ?? '') || (a.end === 'present' ? -1 : 0) - (b.end === 'present' ? -1 : 0)

function Section({
  title,
  recs,
  onConfirmAll,
  children
}: {
  title: string
  recs: Rec[]
  onConfirmAll: (ids: string[]) => void
  children: ReactNode
}) {
  // "Confirm all" sits below the facts, so they are seen first, and never confirms a fact Claude reworded.
  const bulk = bulkConfirmable(recs).map((r) => r.id)
  const oneByOne = reworded(recs).length
  const section = useRef<HTMLElement>(null)
  const heading = () => section.current?.querySelector<HTMLElement>('h2')
  return (
    <section ref={section} className="profile-section" aria-label={title}>
      <Card title={title} titleAs="h2">
        {children}
        {(bulk.length > 0 || oneByOne > 0) && (
          <div className="section-foot">
            {bulk.length > 0 && (
              <Button
                variant="ghost"
                onClick={() => {
                  onConfirmAll(bulk)
                  // The button goes away once they are confirmed: focus stays in this section, at its heading.
                  focusSoon(heading)
                }}
              >
                {confirmAll(bulk.length)}
              </Button>
            )}
            {oneByOne > 0 && <span className="hint">{rewordedOneByOne(oneByOne)}</span>}
          </div>
        )}
      </Card>
    </section>
  )
}

export function ProfileScreen({
  repo,
  rt,
  pause,
  add,
  hand,
  addBreak = false,
  bridge
}: {
  repo: Repo
  rt: Runtime
  pause?: () => Promise<void>
  /** Open "Add by hand" on an achievement in these words. */
  add?: string
  /** Open "Describe in your own words" on this record, for this job requirement (from a fit read). */
  bridge?: { id: string; for?: string }
  /** Open "Add by hand", empty. */
  hand?: boolean
  /** Open "Add a career break" (from Things a reader may ask about). */
  addBreak?: boolean
}) {
  const [store] = useState(() => createProfileStore(repo, rt, { pause }))
  // Words to start "Add by hand" with: from a resume line or a fact the checks left out.
  const [prefill, setPrefill] = useState(add)
  const [showLeft, setShowLeft] = useState(false)
  const [picked, setFilterState] = useState<Filter>('all')
  // Facts confirmed while "Unconfirmed" is shown stay in view until the filter changes, so focus and Undo keep their place.
  const [kept, setKept] = useState<Set<Id>>(new Set())
  const setFilter = (f: Filter) => {
    setKept(new Set())
    setFilterState(f)
  }
  const toast = useToast()
  const page = useRef<HTMLElement>(null)
  /** A record's row in its section, found again after the list is drawn: where focus goes when it is put back. */
  const recordRow =
    (id: string | undefined): FocusTarget =>
    () =>
      Array.from(page.current?.querySelectorAll<HTMLElement>('[data-item]') ?? [])
        .find((el) => el.getAttribute('data-item') === id)
        ?.querySelector<HTMLElement>('.entry-row')
  /** Confirms records, then offers to undo: each goes back to the review it had. */
  const confirmWithUndo = async (ids: string[]) => {
    const prev = ids.flatMap((id) => {
      const r = s.records.find((x) => x.id === id)
      return r ? [{ id, review: r.prov.review }] : []
    })
    const one = ids.length === 1 ? s.records.find((x) => x.id === ids[0]) : undefined
    if (filter === 'unconfirmed') setKept((k) => new Set([...k, ...ids]))
    if (await s.confirm(ids))
      toast.show(confirmedToast(ids.length, one && labelOf(one)), {
        label: UNDO,
        run: () => void s.restore(prev),
        focus: recordRow(ids[0])
      })
  }
  const rejectWithUndo = async (r: Rec) => {
    if (await s.reject(r.id))
      toast.show(rejectedToast(labelOf(r)), {
        label: UNDO,
        run: () => void s.restore([{ id: r.id, review: r.prov.review }]),
        focus: recordRow(r.id)
      })
  }
  const s = useStore(store)
  const browser = useBrowser(rt)
  const handButton = useRef<HTMLButtonElement>(null)
  // Closing "Add by hand" returns focus to the button that opened it.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !s.handOpen) requestAnimationFrame(() => handButton.current?.focus())
    wasOpen.current = s.handOpen
  }, [s.handOpen])
  useEffect(() => {
    void s.load()
    if (add || hand) s.setHandOpen(true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = s.records.filter((r) => r.prov.review !== 'rejected')
  const rejected = s.records.filter((r) => r.prov.review === 'rejected')
  // Bringing back the last rejected fact leaves nothing to show under "Rejected": All is shown.
  const filter: Filter = picked === 'rejected' && rejected.length === 0 ? 'all' : picked
  const unconfirmed = visible.filter((r) => r.prov.review === 'unreviewed').length
  const confirmed = visible.length - unconfirmed
  const shown = (r: Rec) =>
    filter === 'all'
      ? true
      : filter === 'unconfirmed'
        ? r.prov.review === 'unreviewed' || kept.has(r.id)
        : filter === 'confirmed' && r.prov.review === 'confirmed'
  const of = <K extends Kind>(k: K) => visible.filter((r): r is Extract<Rec, { kind: K }> => r.kind === k)
  const shownOf = <K extends Kind>(k: K) => of(k).filter(shown)
  const people = of('person')
  const allPositions = of('position').sort(newestFirst)
  const achievements = shownOf('achievement')
  // A role is shown when it, or something done in it, is: it heads its achievements.
  const positions = allPositions.filter((p) => shown(p) || achievements.some((a) => a.positionId === p.id))
  const sourceOf = (r: Rec) => s.sources.find((x) => x.id === r.prov.sourceId)
  const choices = allPositions.map((p) => ({ id: p.id, label: `${p.title}, ${p.organization}` }))
  const kinds: Kind[] = [
    'position',
    'education',
    'credential',
    'skill',
    'link',
    'achievement',
    ...(people.length ? [] : ['person' as const])
  ]
  const row = (r: Rec) => (
    <RecordRow
      key={r.id}
      rec={r}
      source={sourceOf(r)}
      positions={choices}
      busy={s.busy}
      onConfirm={() => void confirmWithUndo([r.id])}
      onReject={() => void rejectWithUndo(r)}
      onSave={(k, v) => s.save(k, v, r.id)}
      original={r.kind === 'achievement' && r.bridgeOf ? s.records.find((x) => x.id === r.bridgeOf) : undefined}
      startBridge={bridge?.id === r.id ? (bridge.for ?? true) : undefined}
      onBridge={(text) => s.bridge(r.id, text)}
      onPlainTitle={(text) => s.plainTitle(r.id, text)}
      onAliases={(list) => s.setAliases(r.id, list)}
    />
  )
  const group = (title: string, recs: Rec[], body: ReactNode = <EntryList>{recs.map(row)}</EntryList>) =>
    recs.length > 0 && (
      <Section key={title} title={title} recs={recs} onConfirmAll={(ids) => void confirmWithUndo(ids)}>
        {body}
      </Section>
    )

  const positionIds = new Set(positions.map((p) => p.id))
  const loose = achievements.filter((a) => !a.positionId || !positionIds.has(a.positionId))
  const experience = [...positions, ...achievements]
  const live = (src: Source) => visible.filter((r) => r.prov.sourceId === src.id)
  const sources = s.sources
    .filter((src) => src.kind !== 'posting')
    .map((src) => ({
      src,
      n: live(src).length,
      ids: bulkConfirmable(live(src)).map((r) => r.id),
      waiting: live(src).filter((r) => r.prov.review === 'unreviewed').length
    }))
    .filter((x) => x.n > 0 || x.src.kind !== 'typed')
  const factSections = [
    group(PERSON, shownOf('person')),
    group(
      EXPERIENCE,
      experience,
      <>
        <EntryList>
          {positions.map((p) => (
            <div key={p.id}>
              {row(p)}
              {achievements.some((a) => a.positionId === p.id) && (
                <div className="achievements">{achievements.filter((a) => a.positionId === p.id).map(row)}</div>
              )}
            </div>
          ))}
        </EntryList>
        {loose.length > 0 && (
          <>
            <div className="removed-head">{NOT_TIED}</div>
            <EntryList>{loose.map(row)}</EntryList>
          </>
        )}
      </>
    ),
    group(EDUCATION, shownOf('education')),
    group(CREDENTIALS, shownOf('credential')),
    group(SKILLS, shownOf('skill')),
    group(LINKS, shownOf('link'))
  ]
  const anyShown = factSections.some(Boolean)
  const spelled = visible.filter(hasAliases).filter((r) => (r.aliases ?? []).length > 0)

  // The facts lead; adding more sources follows them once there are facts (PRD 6.5, #212).
  const sourcesCard = (
    <section className="profile-section" aria-label={SOURCES}>
      <Card title={SOURCES} titleAs="h2">
        <p className="hint">{INTRO}</p>
        {sources.length > 0 && (
          <Rows label={SOURCES}>
            {sources.map(({ src, n, ids, waiting }) => (
              <Row
                key={src.id}
                label={src.name}
                trailing={
                  ids.length > 0 ? (
                    <Button size="sm" onClick={() => void confirmWithUndo(ids)}>
                      {confirmAllFromSource(ids.length)}
                    </Button>
                  ) : undefined
                }
              >
                {SOURCE_KINDS[src.kind]} · {sourceFacts(n, waiting)}
                {src.url && <span className="profile-source-url">{src.url}</span>}
              </Row>
            ))}
          </Rows>
        )}
        <AddSource
          busy={s.busy}
          notice={s.notice}
          progress={s.progress}
          browser={browser}
          onFile={(f) => void s.addFile(f)}
          onText={s.addText}
          onLink={s.addLink}
          onPage={s.addPage}
          onCancel={s.cancelImport}
        />
        {s.summary && (
          <div className="stack-tight">
            <Banner>{s.summary}</Banner>
            {s.leftOut.length > 0 && (
              <div className="stack-tight left-out">
                <Button variant="ghost" aria-expanded={showLeft} onClick={() => setShowLeft((v) => !v)}>
                  {SHOW_LEFT_OUT}
                </Button>
                {showLeft && (
                  <ul className="plain-list">
                    {s.leftOut.map((words, i) => (
                      <li key={i}>
                        <span>{words}</span>{' '}
                        <Button
                          variant="ghost"
                          aria-label={addByHandLabel(words)}
                          onClick={() => {
                            setPrefill(words)
                            s.setHandOpen(true)
                          }}
                        >
                          {ADD_BY_HAND}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {s.handOpen ? (
          <section aria-label={ADD_BY_HAND} className="profile-hand">
            <h3 className="type-display">{ADD_BY_HAND}</h3>
            <RecordEditor
              key={prefill ?? ''}
              kinds={prefill ? ['achievement', ...kinds.filter((k) => k !== 'achievement')] : kinds}
              initial={prefill ? { text: prefill } : undefined}
              positions={choices}
              onCancel={() => s.setHandOpen(false)}
              onSave={(k, v) => void s.save(k, v)}
            />
          </section>
        ) : (
          <div className="ui-actions">
            <Button ref={handButton} onClick={() => s.setHandOpen(true)}>
              {ADD_BY_HAND}
            </Button>
          </div>
        )}
      </Card>
    </section>
  )
  return (
    <main ref={page} className="page profile">
      <PageHeader
        title={PROFILE}
        lede={visible.length ? factCounts(visible.length, confirmed, unconfirmed) : NO_FACTS_LEDE}
      />
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />

      {(visible.length > 0 || rejected.length > 0) && (
        <Segmented<Filter>
          label={FILTER}
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: FILTER_ALL },
            { id: 'unconfirmed', label: filterUnconfirmed(unconfirmed) },
            { id: 'confirmed', label: FILTER_CONFIRMED },
            ...(rejected.length ? [{ id: 'rejected' as const, label: rejectedList(rejected.length) }] : [])
          ]}
        />
      )}

      {filter === 'unconfirmed' && !anyShown && visible.length > 0 && (
        <Empty title={NOTHING_WAITING}>{NOTHING_WAITING_HINT}</Empty>
      )}
      {filter === 'confirmed' && !anyShown && visible.length > 0 && (
        <Empty title={NONE_CONFIRMED}>{NONE_CONFIRMED_HINT}</Empty>
      )}
      {filter !== 'rejected' && factSections}
      {filter === 'rejected' && rejected.length > 0 && (
        <section className="profile-section" aria-label={rejectedList(rejected.length)}>
          <Card title={rejectedList(rejected.length)} titleAs="h2">
            <p className="hint">{REJECTED_HINT}</p>
            <EntryList>
              {rejected.map((r) => (
                <Entry
                  key={r.id}
                  title={titleOf(r)}
                  aside={
                    <Button
                      aria-label={bringBackLabel(labelOf(r))}
                      disabled={s.busy}
                      onClick={() => {
                        // The fact leaves this list and goes back to its section, shown again under All: focus goes with it.
                        void s.restore([{ id: r.id, review: 'unreviewed' }])
                        setFilter('all')
                        focusSoon(recordRow(r.id))
                      }}
                    >
                      {BRING_BACK}
                    </Button>
                  }
                />
              ))}
            </EntryList>
          </Card>
        </section>
      )}
      {visible.length === 0 && sourcesCard}

      {s.loaded && visible.length === 0 && filter !== 'rejected' && !s.handOpen && (
        <Empty title={NOTHING_YET}>{NOTHING_YET_HINT}</Empty>
      )}

      {visible.length > 0 && (
        <section className="profile-section" aria-label={SPELLINGS}>
          <Card title={SPELLINGS} titleAs="h2">
            <p className="hint">{SPELLINGS_LEDE}</p>
            {spelled.length ? (
              <Rows label={SPELLINGS}>
                {spelled.map((r) => (
                  <Row key={r.id} label={nameOf(r)}>
                    {(r.aliases ?? []).join(', ')}
                  </Row>
                ))}
              </Rows>
            ) : (
              <p>{NO_SPELLINGS}</p>
            )}
          </Card>
        </section>
      )}
      <CareerBreaks
        breaks={s.breaks}
        busy={s.busy}
        startAdding={addBreak}
        onSave={s.saveBreak}
        onRemove={s.removeBreak}
        onPutBack={s.putBackBreak}
      />
      <AnswersPanel repo={repo} records={s.records} />
      {visible.length > 0 && sourcesCard}
      <EditsPanel
        repo={repo}
        rt={rt}
        onConfirmed={() => void s.load()}
        stamp={`${s.sources
          .filter((x) => x.kind === 'linkedin')
          .map((x) => x.id)
          .join(',')}|${s.records.map((r) => `${r.id}:${r.prov.review}`).join(',')}`}
      />
    </main>
  )
}
