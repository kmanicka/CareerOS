import { useLayoutEffect, useRef } from 'react'
import { Counter, LabelRow, fieldClass, useNotes } from './Field'
import type { ReactNode } from 'react'
import './TextArea.css'

export function TextArea({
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
  prose,
  minRows = 3
}: {
  label: string
  value: string
  onChange: (v: string) => void
  modified?: boolean
  onRevert?: () => void
  placeholder?: string
  className?: string
  hint?: ReactNode
  error?: string
  id?: string
  max?: number
  prose?: boolean
  minRows?: number
}) {
  const { id, aria, notes } = useNotes(hint, error, given)
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <div className={fieldClass(modified, className)}>
      <LabelRow
        id={id}
        label={label}
        modified={modified}
        onRevert={onRevert}
        extra={max ? <Counter n={value.length} max={max} /> : null}
      />
      <textarea
        id={id}
        ref={ref}
        rows={minRows}
        className={`textarea ${prose ? 'prose' : ''}`.trim()}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        {...aria}
      />
      {notes}
    </div>
  )
}
