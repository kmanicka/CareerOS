import type { Target } from '../model/types'

export const titleOf = (t: Pick<Target, 'company' | 'role'>) => `${t.company} · ${t.role}`
