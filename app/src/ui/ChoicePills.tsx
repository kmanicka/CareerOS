import { useId } from 'react'
import { useNotes } from './Field'
import './ChoicePills.css'

/**
 * One choice in a form (docs/design/2.5/network.html, Choice pills): real radio buttons drawn as 44px pills, under a
 * legend. Segmented stays for filters. `value` '' is no choice yet. `error` says what's wrong under the pills, and marks
 * them invalid.
 */
export function ChoicePills<T extends string>({
  legend,
  options,
  value,
  onChange,
  error
}: {
  legend: string
  options: { id: T; label: string }[]
  value: T | ''
  onChange: (id: T) => void
  error?: string
}) {
  const name = useId()
  const { aria, notes } = useNotes(null, error)
  return (
    <fieldset className="choice-pills">
      <legend>{legend}</legend>
      <div className="pills">
        {options.map((o) => (
          <label key={o.id} className="choice-pill">
            <input type="radio" name={name} checked={o.id === value} onChange={() => onChange(o.id)} {...aria} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {notes}
    </fieldset>
  )
}
