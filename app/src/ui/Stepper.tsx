import { Check } from 'lucide-react'
import './Stepper.css'

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="stepper" aria-label="Progress">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        return (
          <li key={s} className={`step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="num" aria-hidden>
              {state === 'done' ? <Check size={12} strokeWidth={2.5} /> : i + 1}
            </span>
            <span>{s}</span>
            {state === 'done' && <span className="sr-only"> (done)</span>}
          </li>
        )
      })}
    </ol>
  )
}
