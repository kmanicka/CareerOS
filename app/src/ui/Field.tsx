import { useId, type ReactNode } from 'react'
import { AlertCircle, RotateCcw } from 'lucide-react'
import './Field.css'

interface Base {
  label: string
  modified?: boolean
  onRevert?: () => void
  className?: string
  hint?: ReactNode
  /** What to fix, under the field: the field is marked invalid and says it (aria-describedby). */
  error?: string
  /** The control's id, when something else must point at it (an error summary's link). */
  id?: string
}

/** The control's aria-describedby and aria-invalid, and the lines under it: the error, then the hint. */
export function useNotes(hint: ReactNode, error?: string, given?: string) {
  const made = useId()
  const id = given ?? made
  const describedBy = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
  const notes = (
    <>
      {error && (
        <div className="field-error" id={`${id}-err`}>
          <AlertCircle size={14} aria-hidden />
          {error}
        </div>
      )}
      {hint && (
        <div className="hint" id={`${id}-hint`}>
          {hint}
        </div>
      )}
    </>
  )
  return { id, aria: { 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined }, notes }
}

export function Counter({ n, max }: { n: number; max: number }) {
  if (n < max * 0.7) return <span>{n.toLocaleString()}</span>
  return (
    <span className={n > max ? 'over' : ''}>
      {n.toLocaleString()} / {max.toLocaleString()}
    </span>
  )
}

export function LabelRow({
  id,
  label,
  modified,
  onRevert,
  extra
}: {
  id?: string
  label: string
  modified?: boolean
  onRevert?: () => void
  extra?: ReactNode
}) {
  return (
    <div className="label-row">
      {id ? <label htmlFor={id}>{label}</label> : <span className="flabel">{label}</span>}
      <span className="meta">
        {modified && onRevert && (
          <button type="button" className="revert" onClick={onRevert}>
            <RotateCcw size={11} strokeWidth={2.2} aria-hidden /> Undo edit
          </button>
        )}
        {extra}
      </span>
    </div>
  )
}

export const fieldClass = (modified?: boolean, className?: string) =>
  ['field', modified ? 'marked' : '', className || ''].filter(Boolean).join(' ')

export function Field({
  label,
  value,
  onChange,
  modified,
  onRevert,
  placeholder,
  className,
  hint,
  error,
  id: given,
  max,
  type = 'text'
}: Base & { value: string; onChange: (v: string) => void; placeholder?: string; max?: number; type?: string }) {
  const { id, aria, notes } = useNotes(hint, error, given)
  return (
    <div className={fieldClass(modified, className)}>
      <LabelRow
        id={id}
        label={label}
        modified={modified}
        onRevert={onRevert}
        extra={max ? <Counter n={value.length} max={max} /> : null}
      />
      <input
        id={id}
        type={type}
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        {...aria}
      />
      {notes}
    </div>
  )
}
