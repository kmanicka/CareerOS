import { labelOf } from '../../domain/labels'
import type { Id, NextStep, Rec, ReplyId, Target } from '../../model/types'
import { short } from './Chip'
import { KEEP_GOING, NEXT_JOB_LABEL, NEXT_JOB_WORDS, NEXT_LABEL, confirmStep } from './copy'

// Next steps (#516): what each kind of step says and does, drawn live from the records it names. Claude picks the
// kind and the record; the words and the action are code's. A step whose record is gone isn't drawn.

/** What pressing a step does; the screen runs it. */
export type StepEffect =
  | { do: 'open-job'; targetId: Id }
  | { do: 'read-fit'; targetId: Id }
  | { do: 'talk'; targetId: Id }
  | { do: 'fact'; id: Id }
  /** A suggested message the guided engine answers, as a quick reply does. */
  | { do: 'ask'; reply: ReplyId }
  /** Code's words sent as the person's message, for the coach to do in this conversation. */
  | { do: 'say'; words: string }
  | { do: 'break' }
  /** Do this in Claude chat (#517): a card with the prompt to copy. */
  | { do: 'chat'; prompt: string }

/** The records a step may name, as they are now. */
export interface StepLook {
  targets: Map<Id, Target>
  byId: Map<Id, Rec>
}

export interface DrawnStep {
  label: string
  effect: StepEffect
}

/** A step's words and action, or null when the record it names is gone or rejected. */
export function drawStep(step: NextStep, look: StepLook): DrawnStep | null {
  const job = step.target ? look.targets.get(step.target) : undefined
  switch (step.action) {
    case 'openJob':
      return job ? { label: NEXT_JOB_LABEL.openJob(job), effect: { do: 'open-job', targetId: job.id } } : null
    case 'readFit':
      return job ? { label: NEXT_JOB_LABEL.readFit(job), effect: { do: 'read-fit', targetId: job.id } } : null
    case 'talkJob':
      return job ? { label: NEXT_JOB_LABEL.talkJob(job), effect: { do: 'talk', targetId: job.id } } : null
    case 'prepInterview':
    case 'draftFollowUp':
      return job
        ? {
            label: NEXT_JOB_LABEL[step.action](job),
            effect: { do: 'say', words: NEXT_JOB_WORDS[step.action](job) }
          }
        : null
    case 'confirmFact': {
      const r = step.target ? look.byId.get(step.target) : undefined
      if (!r || r.prov.review === 'rejected') return null
      return { label: confirmStep(short(labelOf(r), 60)), effect: { do: 'fact', id: r.id } }
    }
    case 'addResume':
      return { label: NEXT_LABEL.addResume, effect: { do: 'ask', reply: 'add-resume' } }
    case 'reviewFacts':
      return { label: NEXT_LABEL.reviewFacts, effect: { do: 'ask', reply: 'open-profile' } }
    case 'rolesFit':
      return { label: NEXT_LABEL.rolesFit, effect: { do: 'ask', reply: 'roles-fit' } }
    case 'skillMap':
      return { label: NEXT_LABEL.skillMap, effect: { do: 'ask', reply: 'skill-map' } }
    case 'shortlist':
      return { label: NEXT_LABEL.shortlist, effect: { do: 'ask', reply: 'shortlist' } }
    case 'myPitch':
      return { label: NEXT_LABEL.myPitch, effect: { do: 'ask', reply: 'my-pitch' } }
    case 'takeBreak':
      return { label: NEXT_LABEL.takeBreak, effect: { do: 'break' } }
    case 'inChat':
    case 'askInChat':
      return step.prompt ? { label: NEXT_LABEL[step.action], effect: { do: 'chat', prompt: step.prompt } } : null
    case 'keepGoing':
      return { label: NEXT_LABEL.keepGoing, effect: { do: 'say', words: KEEP_GOING } }
    default:
      // A kind from a later version that this one doesn't know.
      return null
  }
}
