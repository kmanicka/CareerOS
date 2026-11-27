import type { ReactNode } from 'react'
import { AlertCircle, Info } from 'lucide-react'
import './Banner.css'

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : Info
  return (
    <div className={`banner ${tone}`} role={tone === 'error' ? 'alert' : 'note'}>
      <Icon size={16} aria-hidden />
      <div>{children}</div>
    </div>
  )
}
