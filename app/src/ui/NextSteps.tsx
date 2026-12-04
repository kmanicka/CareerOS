import { useId, useState, type ReactNode } from 'react'
import './coach.css'
import './Replies.css'
import './NextSteps.css'

interface Step {
  /** Stable within the list: what `onPick` and `picked` name. */
  id: string
  label: string
  /** One line on why, beside the button; none when there is nothing to say. */
  why?: ReactNode
}

/**
 * Next steps at the end of a coach turn: 1 to 5 buttons, each with its why on the same row (under it when narrow).
 * The first is the coach's pick, filled. Once one is picked the list locks, like quick replies: every step stays
 * readable and focusable, the chosen one is marked aria-pressed and says so in words.
 */
export function NextSteps({
  title,
  steps,
  onPick,
  picked: pickedProp,
  stale = false,
  pickedWords
}: {
  title: string
  steps: Step[]
  onPick: (id: string) => void
  /** The step already chosen, for a conversation read back later. Without it the list tracks its own pick. */
  picked?: string
  /** A newer message has come since: the list stays readable but can't be picked. */
  stale?: boolean
  /** Said before the chosen step's why, such as "You picked this." */
  pickedWords: string
}) {
  const id = useId()
  const [own, setOwn] = useState<string | undefined>(undefined)
  const picked = pickedProp ?? own
  const locked = picked !== undefined || stale
  if (!steps.length) return null
  return (
    <section className={`ui-next${locked ? ' locked' : ''}`} aria-labelledby={`${id}-t`}>
      <h3 className="ui-next-title" id={`${id}-t`}>
        {title}
      </h3>
      <ol className="ui-next-list">
        {steps.map((s, i) => {
          const chosen = picked === s.id
          const hasWhy = s.why !== undefined || chosen
          return (
            <li key={s.id} className="ui-next-step">
              <button
                type="button"
                className={`ui-reply${i === 0 ? ' primary' : ''}`}
                aria-describedby={hasWhy ? `${id}-w${i}` : undefined}
                aria-pressed={locked ? chosen : undefined}
                aria-disabled={locked ? true : undefined}
                onClick={() => {
                  if (locked) return
                  setOwn(s.id)
                  onPick(s.id)
                }}
              >
                {s.label}
              </button>
              {hasWhy && (
                <p className="ui-next-why" id={`${id}-w${i}`}>
                  {chosen && <span className="ui-next-picked">{pickedWords}</span>}
                  {chosen && s.why !== undefined && ' '}
                  {s.why}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
