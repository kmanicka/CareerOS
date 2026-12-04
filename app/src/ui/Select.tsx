import { useId } from 'react'
import { LabelRow, fieldClass } from './Field'
import './Select.css'

export function Select({
  label,
  value,
  onChange,
  options,
  modified,
  onRevert,
  className,
  placeholder = 'Not set'
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
  modified?: boolean
  onRevert?: () => void
  className?: string
  /** The empty choice's words; null for a select that always has a value. */
  placeholder?: string | null
}) {
  const id = useId()
  const opts = value && !options.includes(value) ? [value, ...options] : options
  return (
    <div className={fieldClass(modified, className)}>
      <LabelRow id={id} label={label} modified={modified} onRevert={onRevert} />
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== null && <option value="">{placeholder}</option>}
        {opts.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  )
}
