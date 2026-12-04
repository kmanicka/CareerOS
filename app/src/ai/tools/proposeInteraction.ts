import { z } from 'zod'
import { localDay } from '../../domain/days'
import { CAPABILITIES as C } from '../../workflows/capabilities'
import { tool, type CardRef } from './types'

// A log entry from the person's own words (PRD v2.5 7.2, #525). Code finds the contact by name in the words; Claude is
// told only its id and what happened.
export const proposeInteraction = tool({
  name: 'proposeInteraction',
  kind: 'propose',
  description:
    'Offers to log what the person says they did with a contact they added (messaged, they replied, a call or coffee, an intro, a referral, a thank-you), as a card they save.',
  input: z.object({ words: z.string() }),
  output: z.object({ card: z.string() }).catchall(z.unknown()),
  checks: ['only from the person’s own words', 'only a contact they added'],
  run: (ctx, i): CardRef => {
    const p = C.proposeInteraction.run({ words: i.words, contacts: ctx.contacts, today: localDay(ctx.today) })
    return p
      ? { card: 'interaction', contactId: p.contactId, kind: p.kind }
      : { card: 'none', refused: 'no-interaction' }
  }
})
