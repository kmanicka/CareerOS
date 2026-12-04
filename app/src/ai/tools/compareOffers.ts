import { z } from 'zod'
import { OFFER_TERMS, compareOffers as compare } from '../../domain/offers'
import { tool } from './types'

/**
 * The person's offers side by side (#358, #509, docs/specs/offers.md), by code: their own figures, and only plain sums
 * of them per currency. Never a converted figure, an equity value, a level compared or a market figure.
 */
export const compareOffers = tool({
  name: 'compareOffers',
  kind: 'read',
  description:
    'The person’s offers side by side: the level as the letter says it, each figure they typed (base, bonus, target bonus as an amount or a percent of base, RSU grant with its schedule, how often it vests and its cliff, equity grant with its strike price and share class, sign-on with what is paid back if they leave, other), refreshers and any severance, change-of-control and retention terms in their words. Code sums, per currency, from their own figures only: the cash promised in year 1 (base, a set bonus, sign-on), the target bonus in dollars, each RSU grant’s vest by year at the grant’s value, and each of four years at target with the four together. Different currencies are never converted; hourly figures, refreshers and a grant on a schedule in words are not summed; levels are never compared; equity and terms are never valued. Shows the Offer comparison card.',
  input: z.object({}),
  output: z.object({
    card: z.literal('offers'),
    mixedCurrencies: z.boolean(),
    offers: z.array(
      z.object({
        id: z.string(),
        company: z.string(),
        role: z.string(),
        items: z.array(
          z.object({
            kind: z.string(),
            label: z.string().optional(),
            amount: z.number(),
            currency: z.string().optional(),
            period: z.string(),
            includes: z.string().optional(),
            vesting: z.string().optional(),
            cliff: z.string().optional(),
            strike: z.string().optional(),
            shareClass: z.string().optional(),
            percent: z.number().optional(),
            schedule: z.string().optional(),
            every: z.string().optional(),
            payback: z.string().optional()
          })
        ),
        level: z.string().optional(),
        refreshers: z.string().optional(),
        severance: z.string().optional(),
        changeOfControl: z.string().optional(),
        retention: z.string().optional(),
        firstYear: z.record(z.string(), z.number()),
        targetBonus: z.record(z.string(), z.number()),
        rsuByYear: z.array(z.record(z.string(), z.number())),
        atTargetByYear: z.array(z.record(z.string(), z.number())),
        fourYears: z.record(z.string(), z.number()),
        rsuInWords: z.boolean(),
        hourly: z.boolean()
      })
    )
  }),
  checks: ['the person’s figures only', 'no conversion', 'no equity value', 'terms as typed', 'levels not compared'],
  run: (ctx) => {
    const c = compare(ctx.offers ?? [])
    return {
      card: 'offers' as const,
      mixedCurrencies: c.mixedCurrencies,
      offers: c.columns.map((col) => ({
        id: col.offer.id,
        company: col.offer.company,
        role: col.offer.role,
        items: col.offer.items,
        ...(col.offer.level ? { level: col.offer.level } : {}),
        ...(col.offer.refreshers ? { refreshers: col.offer.refreshers } : {}),
        ...Object.fromEntries(OFFER_TERMS.flatMap((t) => (col.offer[t] ? [[t, col.offer[t]]] : []))),
        firstYear: col.firstYear,
        targetBonus: col.targetPay,
        rsuByYear: col.rsuByYear,
        atTargetByYear: col.years,
        fourYears: col.fourYears,
        rsuInWords: col.rsuInWords,
        hourly: col.hourly
      }))
    }
  }
})
