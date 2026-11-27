import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import { Button, EntryList, Entry } from '../../ui'
import { SaveError } from '../SaveError'
import { createAnswersStore } from './answersStore'
import { ANSWER_WORDS, FORGET, YOUR_ANSWERS, YOUR_ANSWERS_HINT, forgetLabel, youSaid } from './copy'

/** What the person said when jobs asked about must-haves. Shown in Profile; forgetting one makes those jobs ask again. */
export function AnswersPanel({ repo, stamp }: { repo: Repo; stamp?: string }) {
  const [store] = useState(() => createAnswersStore(repo))
  const s = useStore(store)
  useEffect(() => {
    void s.load()
  }, [stamp]) // eslint-disable-line react-hooks/exhaustive-deps
  if (s.answers.length === 0) return null
  return (
    <section className="profile-section" aria-label={YOUR_ANSWERS}>
      <div className="section-head">
        <h2>{YOUR_ANSWERS}</h2>
      </div>
      <p className="hint">{YOUR_ANSWERS_HINT}</p>
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <EntryList>
        {s.answers.map((a) => (
          <Entry key={a.key} title={a.asked} meta={<span>{youSaid(ANSWER_WORDS[a.answer])}</span>}>
            <div className="row-start">
              <Button
                variant="danger"
                disabled={s.busy}
                aria-label={forgetLabel(a.asked)}
                onClick={() => void s.forget(a.key)}
              >
                {FORGET}
              </Button>
            </div>
          </Entry>
        ))}
      </EntryList>
    </section>
  )
}
