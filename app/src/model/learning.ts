// A learning plan's fixed steps (#341). They live here, below the chat feature that shows them, because the format 4
// migration (migrations/learning.ts) writes them into the learning path each plan becomes (PRD v2.5 8.1, 11.2). The
// chat's copy and skill.ts re-export them, so there is one wording.

/** Companies as a short list: "Acme", "Acme and Globex", "Acme, Globex and Initech". */
export function listOf(names: string[]): string {
  const u = [...new Set(names)]
  if (u.length <= 1) return u[0] ?? ''
  return `${u.slice(0, -1).join(', ')} and ${u[u.length - 1]}`
}

export const planRead = (companies: string, one: boolean, gap: string) =>
  `Read how ${companies} ${one ? 'describes' : 'describe'} ${gap}, and write down the tasks it covers.`
export const THOSE_JOBS = 'the jobs that ask for it'
export const PLAN_DO =
  'Do one small piece of hands-on work that uses it, and note what you did and what got in the way.'
export const PLAN_DO_MORE = 'Take that work one step further, and note what you can do now that you couldn’t before.'
export const PLAN_WRITE =
  'Write down what you did in your own words, so you can add it to your profile and talk about it in an interview.'

/**
 * A learning plan's steps, by fixed templates: read the jobs' own words, do the work (one more week of it for each week
 * past three), then describe it. Two weeks folds the work and the writing into the last.
 */
export function planSteps(gap: string, companies: string[], weeks = 3): string[] {
  const names = [...new Set(companies)]
  const read = planRead(names.length ? listOf(names) : THOSE_JOBS, names.length === 1, gap)
  const n = Math.min(6, Math.max(2, Math.round(weeks)))
  if (n === 2) return [read, `${PLAN_DO} ${PLAN_WRITE}`]
  return [read, PLAN_DO, ...Array.from({ length: n - 3 }, () => PLAN_DO_MORE), PLAN_WRITE]
}
