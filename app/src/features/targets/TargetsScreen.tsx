import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, EntryList } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { useBrowser } from '../useBrowser'
import { AddTarget } from './AddTarget'
import { TargetRow } from './TargetRow'
import { TIER_HEADINGS } from './targetLogic'
import { createTargetsStore } from './targetsStore'
import './targets.css'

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
        <h1>Jobs</h1>
        {!open && (
          <Button ref={opener} variant="primary" aria-expanded={false} onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden /> Add job
          </Button>
        )}
      </div>
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <p className="lede">
        Add the jobs you are aiming for, by link or by pasting the posting. Claude reads what each posting asks for. You
        decide how much time each job gets, and what to do next.
      </p>

      {s.saveError && (
        <div className="head-block row-start">
          <Banner tone="error">{s.saveError}</Banner>
          <Button variant="ghost" onClick={s.dismissSaveError}>
            Dismiss
          </Button>
        </div>
      )}
      {open && (
        <section className="add-job" aria-label="Add a job">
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
                Close
              </Button>
            </div>
          )}
        </section>
      )}

      {s.loaded && s.targets.length === 0 && (
        <Empty title="No jobs yet">
          Add a link or paste a posting above. Each job gets a tier, a reason, one next step and a status.
        </Empty>
      )}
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
