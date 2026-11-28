import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import './Entry.css'

export function EntryList({ children }: { children: ReactNode }) {
  return <div className="entries">{children}</div>
}

export function Entry({
  title,
  meta,
  tags,
  marked,
  defaultOpen = false,
  aside,
  href,
  toggleLabel,
  children
}: {
  title: string
  /** When set, the title is a link to this address and a separate chevron button opens the body. */
  href?: string
  /** The chevron button's name when `href` is set. */
  toggleLabel?: string
  meta?: ReactNode
  tags?: ReactNode
  marked?: boolean
  defaultOpen?: boolean
  /** Shown under the row whether or not the body is open. */
  aside?: ReactNode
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
  const cls = ['entry', open ? 'open' : '', marked ? 'marked' : ''].filter(Boolean).join(' ')
  if (href) {
    return (
      <div className={cls}>
        <div className="entry-row linked">
          <div className="entry-main">
            <a className="entry-title" href={href}>
              {title || 'Untitled'}
            </a>
            {meta && <div className="entry-meta">{meta}</div>}
          </div>
          <div className="entry-side">
            {tags}
            {expandable && (
              <button
                type="button"
                className="entry-toggle"
                aria-expanded={open}
                aria-label={toggleLabel ?? `Details for ${title}`}
                onClick={() => setOpen((o) => !o)}
              >
                <ChevronRight size={16} className="chev" aria-hidden />
              </button>
            )}
          </div>
        </div>
        {aside && <div className="entry-aside">{aside}</div>}
        {expandable && open && <div className="entry-body">{children}</div>}
      </div>
    )
  }
  return (
    <div className={cls}>
      {expandable ? (
        <button type="button" className="entry-row" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {head}
        </button>
      ) : (
        <div className="entry-row static">{head}</div>
      )}
      {aside && <div className="entry-aside">{aside}</div>}
      {expandable && open && <div className="entry-body">{children}</div>}
    </div>
  )
}
