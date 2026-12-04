import type { Id, Rec, Source, Target } from '../../model/types'
import { AiError } from '../errors'
import type { ToolContext } from './types'

/** The person's records a tool may show: never a rejected one (PRD 10). */
export const live = (ctx: ToolContext): Rec[] => ctx.records.filter((r) => r.prov.review !== 'rejected')

/** The data the job capabilities read. Deal-breaker answers go in to decide verdicts; none comes back out. */
export const jobsData = (ctx: ToolContext) => ({
  targets: ctx.targets,
  fits: ctx.fits,
  records: live(ctx),
  answers: ctx.answers,
  direction: ctx.direction,
  contacts: ctx.contacts,
  today: ctx.today
})

/** A saved source by id, or a failed call Claude is told about. */
export function sourceOf(ctx: ToolContext, id: Id): Source {
  const s = ctx.sources.find((x) => x.id === id)
  if (!s) throw new AiError('failed', `no source ${id}`)
  return s
}

/** A saved job by id, or a failed call Claude is told about. */
export function targetOf(ctx: ToolContext, id: Id): Target {
  const t = ctx.targets.find((x) => x.id === id)
  if (!t) throw new AiError('failed', `no job ${id}`)
  return t
}
