import type { ReactNode } from 'react'
import { Menu, MenuItem } from './Menu'
import './TabBar.css'

export interface Tab {
  id: string
  label: string
  href: string
  icon: ReactNode
  current?: boolean
  /** A short count on the icon, such as "3"; it is hidden from screen readers, who hear `note` instead. */
  count?: string
  /** Words a screen reader hears after the label, such as ", 3 new from Claude". */
  note?: string
}

/**
 * The bottom bar at phone width: the pages people go to every day, each a 44px target, above the phone's home
 * indicator. With `more`, a last button opens a menu of the other pages; it reads as current while one of them shows.
 */
export function TabBar({
  label,
  tabs,
  more
}: {
  label: string
  tabs: Tab[]
  more?: {
    label: string
    icon: ReactNode
    tabs: Tab[]
    /** Words a screen reader hears after More while one of its pages shows, such as ", showing Coaches". */
    note?: string
  }
}) {
  const moreCurrent = more?.tabs.some((t) => t.current)
  return (
    <nav className="ui-tabs" aria-label={label}>
      {tabs.map((t) => (
        <a key={t.id} className="ui-tab" href={t.href} aria-current={t.current ? 'page' : undefined}>
          <span className="tab-icon">
            {t.icon}
            {t.count && (
              <span className="tab-count" aria-hidden>
                {t.count}
              </span>
            )}
          </span>
          <Label text={t.label} note={t.note} />
        </a>
      ))}
      {more && (
        <Menu
          className="tab-more"
          buttonClass={`ui-tab${moreCurrent ? ' is-current' : ''}`}
          place="up right"
          label={
            <>
              <span className="tab-icon">{more.icon}</span>
              <Label text={more.label} note={moreCurrent ? more.note : undefined} />
            </>
          }
        >
          {more.tabs.map((t) => (
            <MenuItem
              key={t.id}
              current={t.current}
              onSelect={() => {
                location.hash = t.href
              }}
            >
              {t.icon}
              {t.label}
            </MenuItem>
          ))}
        </Menu>
      )}
    </nav>
  )
}

/** A tab's words; with a note, a screen reader hears both as one run of text ("Today, 3 new from Claude"). */
function Label({ text, note }: { text: string; note?: string }) {
  if (!note) return <span>{text}</span>
  return (
    <span>
      <span aria-hidden>{text}</span>
      <span className="sr-only">
        {text}
        {note}
      </span>
    </span>
  )
}
