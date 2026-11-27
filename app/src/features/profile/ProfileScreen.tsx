import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Position, Rec } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, EntryList } from '../../ui'
import { EditsPanel } from '../linkedin'
import { AddSource } from './AddSource'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { RecordEditor } from './RecordEditor'
import { RecordRow } from './RecordRow'
import { createProfileStore } from './profileStore'
import type { Kind } from './recordFields'
import './profile.css'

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
  const unreviewed = recs.filter((r) => r.prov.review === 'unreviewed').map((r) => r.id)
  return (
    <section className="profile-section" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        {unreviewed.length > 0 && (
          <Button variant="ghost" onClick={() => onConfirmAll(unreviewed)}>
            Confirm all
          </Button>
        )}
      </div>
      {children}
    </section>
  )
}

export function ProfileScreen({ repo, rt, pause }: { repo: Repo; rt: Runtime; pause?: () => Promise<void> }) {
  const [store] = useState(() => createProfileStore(repo, rt, { pause }))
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
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = s.records.filter((r) => r.prov.review !== 'rejected')
  const of = <K extends Kind>(k: K) => visible.filter((r): r is Extract<Rec, { kind: K }> => r.kind === k)
  const people = of('person')
  const positions = of('position').sort(newestFirst)
  const achievements = of('achievement')
  const sourceOf = (r: Rec) => s.sources.find((x) => x.id === r.prov.sourceId)
  const choices = positions.map((p) => ({ id: p.id, label: `${p.title}, ${p.organization}` }))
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
      onConfirm={() => void s.confirm([r.id])}
      onReject={() => void s.reject(r.id)}
      onSave={(k, v) => s.save(k, v, r.id)}
    />
  )
  const group = (title: string, recs: Rec[], body: ReactNode = <EntryList>{recs.map(row)}</EntryList>) =>
    recs.length > 0 && (
      <Section title={title} recs={recs} onConfirmAll={(ids) => void s.confirm(ids)}>
        {body}
      </Section>
    )

  const positionIds = new Set(positions.map((p) => p.id))
  const loose = achievements.filter((a) => !a.positionId || !positionIds.has(a.positionId))
  const experience = [...positions, ...achievements]
  const toConfirm = s.sources
    .map((src) => ({
      src,
      n: visible.filter((r) => r.prov.sourceId === src.id && r.prov.review === 'unreviewed').length
    }))
    .filter((x) => x.n > 0)

  return (
    <main className="page profile">
      <h1>Profile</h1>
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <p className="lede">
        Add your resume, or a link to your LinkedIn profile or another page of yours. Claude lists what it finds, and
        you confirm each fact before it is used anywhere. Every fact keeps the words it came from.
      </p>

      {s.saveError && (
        <div className="head-block row-start">
          <Banner tone="error">{s.saveError}</Banner>
          <Button variant="ghost" onClick={s.dismissSaveError}>
            Dismiss
          </Button>
        </div>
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
        <div className="head-block">
          <Banner>{s.summary}</Banner>
        </div>
      )}

      {toConfirm.map(({ src, n }) => (
        <div className="source-row" key={src.id}>
          <span>
            {src.name}: {n} to confirm
          </span>
          <Button onClick={() => void s.confirm(visible.filter((r) => r.prov.sourceId === src.id).map((r) => r.id))}>
            Confirm all from this source
          </Button>
        </div>
      ))}

      <div className="head-block">
        {s.handOpen ? (
          <section aria-label="Add by hand">
            <h2 className="type-serif">Add by hand</h2>
            <RecordEditor
              kinds={kinds}
              positions={choices}
              onCancel={() => s.setHandOpen(false)}
              onSave={(k, v) => void s.save(k, v)}
            />
          </section>
        ) : (
          <Button ref={handButton} onClick={() => s.setHandOpen(true)}>
            Add by hand
          </Button>
        )}
      </div>

      {s.loaded && visible.length === 0 && !s.handOpen && (
        <Empty title="Nothing here yet">
          Add a resume above, or add a fact by hand. Nothing counts until you confirm it.
        </Empty>
      )}

      {group('Person', people)}
      {group(
        'Experience',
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
              <div className="removed-head">Not tied to a position</div>
              <EntryList>{loose.map(row)}</EntryList>
            </>
          )}
        </>
      )}
      {group('Education', of('education'))}
      {group('Credentials', of('credential'))}
      {group('Skills', of('skill'))}
      {group('Links', of('link'))}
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
