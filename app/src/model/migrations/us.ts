import type { Repo } from '../repo'
import type { EligibilityAnswer } from '../types'

// Migration step `4-us-private` (docs/specs/model.md, PRD v2.5 11.2): CareerOS 2.5 is for the US only (#505). The
// fields that must never reach Claude move into `private` (repo.movePrivate), `searching` becomes 'us' for everyone,
// and someone who had chosen another country gets the one-time note (`usNote`).

const WORK = 'work-authorization'

/**
 * The must-have answers once the person searches in the US, for someone whose answer to "Where are you searching?" was
 * `searching`. Before 2.5 a work authorization answer under the plain key was about the country they searched in, and
 * one about the US, from a job that named it, was kept as `work-authorization:us` (#424). For someone who searched
 * elsewhere, the US answer takes the plain key and the other one is kept under its country's key, where nothing reads
 * it; their answer to "Will you need them to sponsor you?" was about that country too, so it goes and is asked again.
 * Each holds for an answer for one job (`key@job`) too. Anyone else's answers stay as they are.
 */
export function usAnswers(answers: EligibilityAnswer[], searching: string | undefined): EligibilityAnswer[] {
  if (!searching || searching === 'us') return answers
  const out: EligibilityAnswer[] = []
  for (const a of answers) {
    const at = a.key.indexOf('@')
    const [base, job] = at < 0 ? [a.key, ''] : [a.key.slice(0, at), a.key.slice(at)]
    if (base === 'sponsorship') continue
    if (base === WORK) out.push({ ...a, key: `${WORK}:${searching}${job}` })
    else if (base === `${WORK}:us`) out.push({ ...a, key: `${WORK}${job}` })
    else out.push(a)
  }
  return out
}

/**
 * The step. It reads where the person searched before anything moves; the answers are fixed as they move, once, and
 * `searching` is set last, so a run that stops partway and runs again ends the same.
 */
export async function usPrivate(repo: Repo): Promise<void> {
  const searching = (await repo.prefs()).searching as string | undefined
  await repo.movePrivate((answers) => usAnswers(answers, searching))
  await repo.setPrefs({ searching: 'us', ...(searching && searching !== 'us' ? { usNote: true } : {}) })
}
