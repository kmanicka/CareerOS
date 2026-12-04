import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import './Menu.css'

const CloseCtx = createContext<() => void>(() => {})

/**
 * A button that opens a menu. With `name`, the button is an icon only (`label` is the icon) and `name` is what it is
 * called, such as "Conversation options".
 */
export function Menu({
  label,
  name,
  children,
  place = 'down left',
  className = '',
  buttonClass,
  disabled
}: {
  label: ReactNode
  name?: string
  disabled?: boolean
  children: ReactNode
  place?: string
  className?: string
  /** The button's own class, such as the bottom bar's tab; it then shows `label` alone, with no arrow. */
  buttonClass?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key === 'Tab') {
      setOpen(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    if (!items.length) return
    const i = items.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : e.key === 'ArrowDown'
            ? (i + 1) % items.length
            : (i - 1 + items.length) % items.length
    items[next].focus()
  }

  return (
    <div className={`menu-anchor ${className}`.trim()} ref={ref} onKeyDown={onKeyDown}>
      <button
        type="button"
        ref={triggerRef}
        className={buttonClass ?? (name ? 'icon-btn' : 'btn')}
        aria-label={name}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        {!name && !buttonClass && <ChevronDown size={14} aria-hidden />}
      </button>
      {open && (
        <div className={`menu ${place}`} role="menu" id={menuId}>
          <CloseCtx.Provider value={() => close()}>{children}</CloseCtx.Provider>
        </div>
      )}
    </div>
  )
}

export function MenuItem({
  onSelect,
  danger,
  current,
  children
}: {
  onSelect: () => void
  danger?: boolean
  /** The item is the page shown. */
  current?: boolean
  children: ReactNode
}) {
  const close = useContext(CloseCtx)
  return (
    <button
      type="button"
      role="menuitem"
      className={danger ? 'danger' : ''}
      aria-current={current ? 'page' : undefined}
      onClick={() => {
        onSelect()
        close()
      }}
    >
      {children}
    </button>
  )
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="menu-label">{children}</div>
}

export function MenuRule() {
  return <hr />
}
