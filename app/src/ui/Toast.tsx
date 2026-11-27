import { useEffect, useRef, useSyncExternalStore } from 'react'
import './Toast.css'

/** A button on a toast, such as Undo. */
type ToastAction = { label: string; run: () => void }
type Item = { id: number; message: string; action?: ToastAction; ms: number }
let items: Item[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const snapshot = () => items

/** Shows a message for four seconds, or ten when it has an action. It waits while the pointer or focus is on it. */
function show(message: string, action?: ToastAction) {
  items = [...items, { id: ++seq, message, ...(action ? { action } : {}), ms: action ? 10000 : 4000 }]
  emit()
}
function dismiss(id: number) {
  items = items.filter((i) => i.id !== id)
  emit()
}

export function useToast() {
  return { show }
}

function ToastItem({ item }: { item: Item }) {
  const held = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const start = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!held.current) dismiss(item.id)
    }, item.ms)
  }
  useEffect(() => {
    start()
    return () => clearTimeout(timer.current)
  }, [item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const hold = () => {
    held.current = true
    clearTimeout(timer.current)
  }
  const release = () => {
    held.current = false
    start()
  }
  return (
    <div className="toast" onMouseEnter={hold} onMouseLeave={release} onFocus={hold} onBlur={release}>
      <span>{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            item.action?.run()
            dismiss(item.id)
          }}
        >
          {item.action.label}
        </button>
      )}
    </div>
  )
}

export function ToastHost() {
  const list = useSyncExternalStore(subscribe, snapshot)
  // Messages belong to the host that shows them: when it goes, so do they.
  useEffect(
    () => () => {
      items = []
    },
    []
  )
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {list.map((i) => (
        <ToastItem key={i.id} item={i} />
      ))}
    </div>
  )
}
