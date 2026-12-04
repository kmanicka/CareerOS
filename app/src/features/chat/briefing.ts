import { runTurn } from '../../ai/chat'
import { ownFigures } from '../../domain/offers'
import type { Repo } from '../../model/repo'
import type { Coach, FitRead, Id, InboxItem } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { definitionOf } from '../coaches'
import { QUIET_RULES } from './claude'
import { chatFlag, coachState } from './mode'
import { wellbeingOf } from './wellbeing'

// A briefing's next steps from Claude, when CareerOS opens and a coach's run is due (PRD v2.5 9.5, #539). One coach
// turn through the chat loop, with only what the coach may read; only its suggestNext steps are kept, each why with
// the facts it marks, so the inbox's own check passes them again. Its sentences are never shown.

type Step = Extract<InboxItem, { kind: 'briefing' }>['next'][number]

/** The person's words for the turn: never shown, never stored. */
const ASK = 'Write my briefing: in one sentence, what matters most this week, then call suggestNext with my next steps.'
/** The most a why may hold in the inbox (model/schemas.ts). */
const WHY_MAX = 200

/** A checked why with its facts marked again, before its last stop: "It fits [f:rec_1]." */
const marked = (w: { text: string; facts: Id[] }) =>
  w.text.replace(/[.!?]*$/, (end) => `${w.facts.map((f) => ` [f:${f}]`).join('')}${end}`)

/**
 * The coach's next steps for a briefing, or null where Claude can't take chat turns here, the turn failed or it gave
 * none: the caller uses code's steps then. Quieter mode asks for one step and keeps one.
 */
export async function briefingSteps(
  rt: Runtime,
  repo: Repo,
  coach: Coach,
  quiet: boolean,
  now: Date,
  flag = chatFlag()
): Promise<Step[] | null> {
  if ((await coachState(rt, flag)).mode !== 'chat') return null
  const [records, direction, targets, reads, answers, contacts, breaks, resumes, plans, paths, stories, offers] =
    await Promise.all([
      repo.records.all(),
      repo.direction(),
      repo.targets.all(),
      repo.fitReads.all(),
      repo.answers(),
      repo.contacts.all(),
      repo.careerBreaks.all(),
      repo.resumes.all(),
      repo.plans.all(),
      repo.learningPaths.all(),
      repo.stories.all(),
      repo.offers.all()
    ])
  const [drafts, interactions, events, sources] = await Promise.all([
    repo.drafts.all(),
    repo.interactions.all(),
    repo.events.all(),
    repo.sources.all()
  ])
  const fits = new Map<Id, FitRead>()
  for (const f of reads) if ((fits.get(f.targetId)?.createdAt ?? '') < f.createdAt) fits.set(f.targetId, f)
  const base = definitionOf(coach.id, [coach])
  try {
    const out = await runTurn(
      rt,
      {
        coach: quiet ? { ...base, rules: [...QUIET_RULES, ...base.rules] } : base,
        records,
        direction,
        messages: [],
        message: { words: ASK },
        maxBytes: await rt.ai.maxPromptBytes(),
        flagged: (t) => wellbeingOf(t) !== null,
        conversationType: 'topic',
        tools: {
          records,
          direction,
          targets,
          fits,
          answers,
          contacts,
          breaks,
          resumes,
          plans,
          paths,
          stories,
          offers,
          drafts,
          interactions,
          events,
          sources,
          today: now,
          coach: coach.id,
          coaches: [coach.id]
        }
      },
      { enabled: true, pastedText: ownFigures(offers) }
    )
    const steps = out.next.flatMap(({ why, ...s }): Step[] => {
      const w = why && !why.unmarked ? marked(why) : ''
      return w && w.length <= WHY_MAX ? [{ ...s, why: w }] : []
    })
    return steps.length ? steps.slice(0, quiet ? 1 : steps.length) : null
  } catch {
    return null
  }
}
