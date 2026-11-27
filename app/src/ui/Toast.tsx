import { useEffect, useSyncExternalStore } from 'react'
import './Toast.css'

type Item = { id: number; message: string }
let items: Item[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const snapshot = () => items

function show(message: string) {
  items = [...items, { id: ++seq, message }]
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
  useEffect(() => {
    const t = setTimeout(() => dismiss(item.id), 4000)
    return () => clearTimeout(t)
  }, [item.id])
  return <div className="toast">{item.message}</div>
}

export function ToastHost() {
  const list = useSyncExternalStore(subscribe, snapshot)
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {list.map((i) => (
        <ToastItem key={i.id} item={i} />
      ))}
    </div>
  )
}
