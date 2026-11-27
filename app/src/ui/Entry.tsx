import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

export function EntryList({ children }: { children: ReactNode }) {
  return <div className="entries">{children}</div>
}

export function Entry({
  title, meta, tags, marked, defaultOpen = false, children
}: {
  title: string
  meta?: ReactNode
  tags?: ReactNode
  marked?: boolean
  defaultOpen?: boolean
  children?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const expandable = children !== undefined && children !== null
  const head = (
    <>
      <div className="entry-main">
        <div className={`entry-title ${title ? '' : 'untitled'}`.trim()}>{title || 'Untitled'}</div>
        {meta && <div className="entry-meta">{meta}</div>}
      </div>
      <div className="entry-side">
        {tags}
        {expandable && <ChevronRight size={16} className="chev" aria-hidden />}
      </div>
    </>
  )
  return (
    <div className={['entry', open ? 'open' : '', marked ? 'marked' : ''].filter(Boolean).join(' ')}>
      {expandable ? (
        <button type="button" className="entry-row" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {head}
        </button>
      ) : (
        <div className="entry-row static">{head}</div>
      )}
      {expandable && open && <div className="entry-body">{children}</div>}
    </div>
  )
}
