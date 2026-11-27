import { CalendarCheck, Crosshair, MessageSquareText, Settings, UserRound, type LucideIcon } from 'lucide-react'

export interface NavItem {
  id: 'today' | 'profile' | 'targets' | 'feedback' | 'settings'
  label: string
  hash: string
  icon: LucideIcon
}

export const NAV: NavItem[] = [
  { id: 'today', label: 'Today', hash: '#/today', icon: CalendarCheck },
  { id: 'profile', label: 'Profile', hash: '#/profile', icon: UserRound },
  { id: 'targets', label: 'Jobs', hash: '#/targets', icon: Crosshair },
  { id: 'feedback', label: 'Feedback', hash: '#/feedback', icon: MessageSquareText },
  { id: 'settings', label: 'Settings', hash: '#/settings', icon: Settings }
]
