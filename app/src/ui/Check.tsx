import { fieldClass } from './Field'
import './Check.css'

export function Check({
  label,
  checked,
  onChange,
  modified,
  className
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  modified?: boolean
  className?: string
}) {
  return (
    <div className={fieldClass(modified, className)}>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
    </div>
  )
}
