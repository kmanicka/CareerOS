import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { Button, Empty, EntryList } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { AddTarget } from './AddTarget'
import { TargetRow } from './TargetRow'
import { ADD_A_JOB, ADD_JOB, CLOSE, INTRO, JOBS, NO_JOBS, NO_JOBS_HINT, TIER_HEADINGS } from './copy'
import { createTargetsStore } from './targetsStore'
import './targets.css'
import { SaveError } from '../SaveError'

export function TargetsScreen({ repo, rt, today = () => new Date() }: { repo: Repo; rt: Runtime; today?: () => Date }) {
  const [store] = useState(() => createTargetsStore(repo, rt))
  const s = useStore(store)
  const browser = useBrowser(rt)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // The list comes first. The add form opens from "Add job", and is open from the start when there are no jobs yet.
  const [adding, setAdding] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const open = adding || (s.loaded && s.targets.length === 0)
  const added = async (read: Promise<boolean>) => {
    const ok = await read
    if (ok && adding) {
      setAdding(false)
      opener.current?.focus()
    }
    return ok
  }

  const now = today()
  return (
    <main className="page targets">
      <div className="targets-head">
        <h1>{JOBS}</h1>
        {!open && (
          <Button ref={opener} variant="primary" aria-expanded={false} onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden /> {ADD_JOB}
          </Button>
        )}
      </div>
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <p className="lede">{INTRO}</p>

      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {open && (
        <section className="add-job" aria-label={ADD_A_JOB}>
          <AddTarget
            busy={s.busy}
            reading={s.reading}
            notice={s.notice}
            pending={s.pending}
            browser={browser}
            onLink={(u) => added(s.addLink(u))}
            onText={(t) => added(s.addText(t))}
            onDetails={(c, r) => added(s.saveDetails(c, r))}
            onCancelDetails={s.cancelDetails}
          />
          {adding && s.targets.length > 0 && (
            <div className="row-start">
              <Button
                variant="ghost"
                onClick={() => {
                  setAdding(false)
                  s.cancelDetails()
                }}
              >
                {CLOSE}
              </Button>
            </div>
          )}
        </section>
      )}

      {s.loaded && s.targets.length === 0 && <Empty title={NO_JOBS}>{NO_JOBS_HINT}</Empty>}
      {([1, 2, 3, 4] as const).map((tier) => {
        const rows = s.targets.filter((t) => t.tier === tier)
        return (
          rows.length > 0 && (
            <section className="tier-section" key={tier} aria-label={TIER_HEADINGS[tier]}>
              <div className="section-head">
                <h2>{TIER_HEADINGS[tier]}</h2>
              </div>
              <EntryList>
                {rows.map((t) => (
                  <TargetRow
                    key={t.id}
                    target={t}
                    today={now}
                    saving={s.savingId === t.id}
                    onEdit={(edit) => void s.edit(t.id, edit)}
                    onRemove={() => void s.remove(t.id)}
                    onOpen={(u) => rt.openExternal(u)}
                  />
                ))}
              </EntryList>
            </section>
          )
        )
      })}
    </main>
  )
}
