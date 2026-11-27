import type { ReactNode } from 'react'

export function Tag({ tone, children }: { tone?: 'marker' | 'new' | 'del'; children: ReactNode }) {
  const cls = ['tag', tone && tone !== 'marker' ? tone : ''].filter(Boolean).join(' ')
  return <span className={cls}>{children}</span>
}
