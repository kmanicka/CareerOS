import { z } from 'zod'
import { BUILT_IN_COACHES } from '../../model/types'
import { tool, type CardRef } from './types'

/**
 * The coaches a conversation can be handed to: a built-in one, or one of the person's own by its id (`coach_` and
 * letters, digits and underscores, model/ids.ts; #522). Which are on comes from the context.
 */
const coachId = z.union([z.enum(BUILT_IN_COACHES), z.string().regex(/^coach_[A-Za-z0-9_]{1,58}$/)])

/**
 * Offers the person a Hand-over card to another coach (docs/specs/coaches.md). It never switches anything: only the
 * person's Switch does, and code writes the new coach's brief.
 */
export const handOver = tool({
  name: 'handOver',
  kind: 'propose',
  description:
    'Offer the person a hand-over to another coach that leads this work: the Career coach (jobs, fit, resume, screen prep, offers), the Skill coach (skills, gaps, learning plans), the Interview coach (stories, mock interviews, prep for a job), the Networking coach (outreach plans, contacts, drafts), the Offer coach (an offer: what to ask, a counter, saying yes), or one of the person’s own coaches that are on, by its id. Shows a card with Switch and Stay; only the person switches.',
  input: z.object({ to: coachId }),
  output: z.union([
    z.object({ card: z.literal('handover'), to: coachId }),
    z.object({ card: z.literal('none'), refused: z.enum(['same-coach', 'not-enabled']) })
  ]),
  checks: ['another coach that is on', 'the person switches'],
  run: (ctx, { to }): CardRef => {
    if (ctx.coach === to) return { card: 'none', refused: 'same-coach' }
    // Without the list of coaches that are on, only a built-in coach can be offered.
    const on: readonly string[] = ctx.coaches ?? BUILT_IN_COACHES
    if (!on.includes(to)) return { card: 'none', refused: 'not-enabled' }
    return { card: 'handover', to }
  }
})
