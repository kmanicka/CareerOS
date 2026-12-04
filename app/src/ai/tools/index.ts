import { z } from 'zod'
import { asData } from '../../honesty/checks'
import type { ChatTool } from '../../runtime/types'
import { assessFit } from './assessFit'
import { batchRead } from './batchRead'
import { buildStory } from './buildStory'
import { compareOffers } from './compareOffers'
import { draftMessage } from './draftMessage'
import { draftOfferReply } from './draftOfferReply'
import { draftPitch } from './draftPitch'
import { explainLine } from './explainLine'
import { firstNinetyDays } from './firstNinetyDays'
import { firstWeekPlan } from './firstWeekPlan'
import { gapsAcrossJobs } from './gapsAcrossJobs'
import { getFitRead } from './getFitRead'
import { getJob } from './getJob'
import { handOver } from './handOver'
import { interviewPrep } from './interviewPrep'
import { leaveOut } from './leaveOut'
import { listContacts } from './listContacts'
import { listFacts } from './listFacts'
import { listJobs } from './listJobs'
import { listStories } from './listStories'
import { mockInterview } from './mockInterview'
import { prepSheet } from './prepSheet'
import { privacyFacts } from './privacyFacts'
import { profileStatus } from './profileStatus'
import { proposeBridge } from './proposeBridge'
import { proposeCareerBreak } from './proposeCareerBreak'
import { proposeContact } from './proposeContact'
import { proposeCredential } from './proposeCredential'
import { proposeEdit } from './proposeEdit'
import { proposeFact } from './proposeFact'
import { readLink } from './readLink'
import { readPosting } from './readPosting'
import { readResume } from './readResume'
import { recruiterFlags } from './recruiterFlags'
import { routes } from './routes'
import { saveOutreachPlan } from './saveOutreachPlan'
import { savePlan } from './savePlan'
import { setDirection } from './setDirection'
import { shortlist } from './shortlist'
import { skillMap } from './skillMap'
import { suggestRoles } from './suggestRoles'
import { writeLinkedInEdits } from './writeLinkedInEdits'
import { writeResume } from './writeResume'
import type { Tool } from './types'

export type { CardRef, Tool, ToolContext } from './types'

// The tool registry for 2.0b (PRD v2.1 section 10, #326): every tool Claude may call in a chat turn. Each wraps one
// capability (workflows/capabilities.ts) and holds no logic of its own; none writes a record.

/** Every tool, by name. */
export const TOOLS: Record<string, Tool<any, any>> = {
  assessFit,
  batchRead,
  buildStory,
  compareOffers,
  draftMessage,
  draftOfferReply,
  draftPitch,
  explainLine,
  firstNinetyDays,
  firstWeekPlan,
  gapsAcrossJobs,
  getFitRead,
  getJob,
  handOver,
  interviewPrep,
  leaveOut,
  listContacts,
  listFacts,
  listJobs,
  listStories,
  mockInterview,
  prepSheet,
  privacyFacts,
  profileStatus,
  proposeBridge,
  proposeCareerBreak,
  proposeContact,
  proposeCredential,
  proposeEdit,
  proposeFact,
  readLink,
  readPosting,
  readResume,
  recruiterFlags,
  routes,
  saveOutreachPlan,
  savePlan,
  setDirection,
  shortlist,
  skillMap,
  suggestRoles,
  writeLinkedInEdits,
  writeResume
}

/** The most tools one call offers (PRD 10). */
export const MAX_TOOLS = 16

/** What a conversation is about: a topic, or one job. */
export type ConversationType = 'topic' | 'job'

const OFFERED: Record<ConversationType, string[]> = {
  topic: [
    'profileStatus',
    'listFacts',
    'skillMap',
    'gapsAcrossJobs',
    'listJobs',
    'shortlist',
    'firstWeekPlan',
    'privacyFacts',
    'readResume',
    'readLink',
    'readPosting',
    'batchRead',
    'suggestRoles',
    'setDirection',
    'writeLinkedInEdits'
  ],
  job: [
    'getJob',
    'getFitRead',
    'listFacts',
    'assessFit',
    'writeResume',
    'listContacts',
    'proposeContact',
    'draftMessage',
    'recruiterFlags',
    'prepSheet',
    'proposeEdit',
    'proposeBridge',
    'proposeCredential',
    'proposeFact',
    'leaveOut',
    'savePlan'
  ]
}

/**
 * The tools that read fetched or pasted text. `readLink`, `readPosting` and `batchRead` start from the person's paste or
 * the button they pressed (ai/chat.ts), so a typed question with neither doesn't need them: their places go to coaching
 * tools.
 */
const FETCHING = ['readResume', 'readLink', 'readPosting', 'batchRead']
/**
 * Tools only some coaches have, offered when the coach's own list names them (the Interview, Networking and Offer
 * coaches' tools, and handOver). The Career coach's 2.0 lists above stay as they were.
 */
const COACH_ONLY: Record<ConversationType, string[]> = {
  topic: [
    'handOver',
    'compareOffers',
    'draftOfferReply',
    'buildStory',
    'listStories',
    'mockInterview',
    'interviewPrep',
    'saveOutreachPlan'
  ],
  job: [
    'handOver',
    'draftOfferReply',
    'buildStory',
    'listStories',
    'mockInterview',
    'interviewPrep',
    'saveOutreachPlan'
  ]
}
/**
 * Coach tools offered after the type's own, so they never push a 2.0 tool out of the Career coach's 16: the Offer
 * coach's `compareOffers` in a job's conversation (#360). The Career coach's list names it too, and the cut drops it.
 */
const COACH_AFTER: Record<ConversationType, string[]> = { topic: [], job: ['compareOffers'] }
/** What a topic conversation offers in their places, when nothing was pasted or pressed (M7). */
const COACHING: Record<ConversationType, string[]> = {
  topic: ['draftPitch', 'savePlan', 'proposeCareerBreak', 'routes'],
  job: []
}

/**
 * Once the person has accepted a job (#361), `firstNinetyDays` takes a place that is over: the First-week plan's in a
 * topic conversation, and the recruiter flags' in the accepted job's conversation. So it is offered only then, and the
 * Career coach's lists stay at 16.
 */
const STARTED: Record<ConversationType, string> = { topic: 'firstWeekPlan', job: 'recruiterFlags' }

/**
 * The tools a conversation of this type offers a coach, at most 16: the type's tools that are also in the coach's own
 * list (docs/specs/coaches.md), the coach's own tools for this type first. Without a list, the type's tools. `started`
 * is set when a job is Accepted: in a topic conversation any job, in a job's conversation that job.
 */
export function toolsFor(
  type: ConversationType,
  o: { fetching?: boolean; coach?: readonly string[]; started?: boolean } = { fetching: true }
): Tool<any, any>[] {
  const fetching = o.fetching ?? true
  const offered = o.started ? OFFERED[type].map((n) => (n === STARTED[type] ? 'firstNinetyDays' : n)) : OFFERED[type]
  const names = fetching ? offered : [...offered.filter((n) => !FETCHING.includes(n)), ...COACHING[type]]
  // A coach's own tools come first, so the cut at 16 never drops them (#352).
  const mine = o.coach
    ? [...new Set([...(COACH_ONLY[type] ?? []), ...names, ...COACH_AFTER[type]])].filter((n) => o.coach!.includes(n))
    : names
  return mine.map((n) => TOOLS[n]).slice(0, MAX_TOOLS)
}

/** The tools in the shape `sample` takes: name, description and the input's JSON Schema. */
export function toSampleTools(list: Tool<any, any>[]): ChatTool[] {
  return list.map((t) => {
    const { $schema: _drop, ...schema } = z.toJSONSchema(t.input, { io: 'input' }) as Record<string, unknown>
    void _drop
    return { name: t.name, description: t.description, inputSchema: { type: 'object', ...schema } }
  })
}

/** A tool's result as Claude reads it: JSON, inside `asData` when it holds posting, page or resume text. */
export function resultText(t: Tool<any, any>, out: unknown): string {
  const json = JSON.stringify(out ?? null)
  return t.fence ? asData(t.fence, json) : json
}
