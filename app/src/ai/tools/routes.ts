import { z } from 'zod'
import { tool, type CardRef } from './types'

/** The routes the Routes card shows, by id; their words are fixed, for the US, in the chat feature's copy. */
const ROUTES = ['returnship', 'refresher', 'contract', 'part-time'] as const

export const routes = tool({
  name: 'routes',
  kind: 'read',
  description:
    'The routes back in after a career break (returnship, a refresher or credential update, contract and part-time work), as a Routes card. Fixed words; names no programme or employer.',
  input: z.object({}),
  output: z.object({ card: z.literal('routes'), routes: z.array(z.string()) }),
  checks: ['fixed copy', 'no programme, employer or figure'],
  run: (): CardRef & { card: 'routes'; routes: string[] } => ({ card: 'routes', routes: [...ROUTES] })
})
