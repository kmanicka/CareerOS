import {
  CalendarCheck,
  Crosshair,
  GraduationCap,
  MessagesSquare,
  Settings,
  UserRound,
  Users,
  type LucideIcon
} from 'lucide-react'

export interface NavItem {
  id: 'today' | 'targets' | 'network' | 'learn' | 'coaches' | 'profile' | 'settings'
  label: string
  hash: string
  icon: LucideIcon
}

/** The seven pages, in the one order the rail and the phone's bottom bar keep (PRD 2.5 section 11.4). */
export const NAV: NavItem[] = [
  { id: 'today', label: 'Today', hash: '#/today', icon: CalendarCheck },
  { id: 'targets', label: 'Jobs', hash: '#/targets', icon: Crosshair },
  { id: 'network', label: 'Network', hash: '#/network', icon: Users },
  { id: 'learn', label: 'Learn', hash: '#/learn', icon: GraduationCap },
  { id: 'coaches', label: 'Coaches', hash: '#/coaches', icon: MessagesSquare },
  { id: 'profile', label: 'Profile', hash: '#/profile', icon: UserRound },
  { id: 'settings', label: 'Settings', hash: '#/settings', icon: Settings }
]

/** How many pages the phone's bottom bar shows; the rest are under More. */
export const BAR_PAGES = 4

/** Said when the last new item from Claude is accepted or dismissed. */
export const NOTHING_NEW_FROM_CLAUDE = 'Nothing new from Claude'

/**
 * The count of new items from Claude, beside Today: what shows (stopping at 99+) and what a screen reader hears. None
 * at zero, and none while the count is not known.
 */
export function fromClaudeCount(n: number | null): { shown: string; said: string } | null {
  if (n === null || n <= 0) return null
  return { shown: n > 99 ? '99+' : String(n), said: `${n} new from Claude` }
}
