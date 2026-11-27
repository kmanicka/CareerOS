import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, Empty, EntryList } from '../../ui'
import { LoadFailed } from '../LoadFailed'
import { AddTarget } from './AddTarget'
import { TargetRow } from './TargetRow'
import { TIER_HEADINGS } from './targetLogic'
import { createTargetsStore } from './targetsStore'
import './targets.css'

export function TargetsScreen({ repo, rt, today = () => new Date() }: { repo: Repo; rt: Runtime; today?: () => Date }) {
  const [store] = useState(() => createTargetsStore(repo, rt))
  const s = useStore(store)
  useEffect(() => { void s.load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const now = today()
  return (
    <main className="page targets">
      <h1>Jobs</h1>
      {s.loadError && <LoadFailed onRetry={() => void s.load()} />}
      <p className="lede">Add the jobs you are aiming for, by link or by pasting the posting. Claude reads what each posting asks for. You decide how much time each job gets, and what to do next.</p>

      {s.saveError && (
        <div className="head-block row-start">
          <Banner tone="error">{s.saveError}</Banner>
          <Button variant="ghost" onClick={s.dismissSaveError}>Dismiss</Button>
        </div>
      )}
      <AddTarget
        busy={s.busy} notice={s.notice} pending={s.pending}
        onLink={s.addLink} onText={s.addText} onDetails={s.saveDetails} onCancelDetails={s.cancelDetails}
      />

      {s.loaded && s.targets.length === 0 && (
        <Empty title="No jobs yet">Add a link or paste a posting above. Each job gets a tier, a reason, one next step and a status.</Empty>
      )}
      {([1, 2, 3, 4] as const).map((tier) => {
        const rows = s.targets.filter((t) => t.tier === tier)
        return rows.length > 0 && (
          <section className="tier-section" key={tier} aria-label={TIER_HEADINGS[tier]}>
            <div className="section-head"><h2>{TIER_HEADINGS[tier]}</h2></div>
            <EntryList>
              {rows.map((t) => (
                <TargetRow
                  key={t.id} target={t} today={now} saving={s.savingId === t.id}
                  onEdit={(edit) => void s.edit(t.id, edit)} onRemove={() => void s.remove(t.id)} onOpen={(u) => rt.openExternal(u)}
                />
              ))}
            </EntryList>
          </section>
        )
      })}
    </main>
  )
}
