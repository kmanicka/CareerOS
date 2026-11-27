import { useId, useLayoutEffect, useRef } from 'react'
import { Counter, LabelRow, fieldClass } from './Field'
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
  max?: number
  prose?: boolean
  minRows?: number
}) {
  const id = useId()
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
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <div className="hint" id={`${id}-hint`}>
          {hint}
        </div>
      )}
    </div>
  )
}
