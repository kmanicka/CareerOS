import { z } from 'zod'
import { CAPABILITIES as C } from '../../workflows/capabilities'
import { tool } from './types'
import { live } from './data'

export const firstWeekPlan = tool({
  name: 'firstWeekPlan',
  kind: 'read',
  description: 'The First-week plan’s steps and which are done.',
  input: z.object({}),
  output: C.firstWeekPlan.output,
  checks: ['no rejected facts'],
  run: (ctx) =>
    C.firstWeekPlan.run({
      records: live(ctx),
      sources: ctx.sources,
      targets: ctx.targets,
      done: ctx.plans.flatMap((p) => (p.kind === 'first-week' && !p.removed ? p.done : []))
    })
})
