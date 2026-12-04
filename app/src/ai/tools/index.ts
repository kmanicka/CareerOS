import { z } from 'zod'
import { asData } from '../../honesty/checks'
import type { CoachToolGroup } from '../../model/types'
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
import { proposeInteraction } from './proposeInteraction'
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
  proposeInteraction,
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

/** What a conversation is about: a topic, or one job. */
export type ConversationType = 'topic' | 'job'

/**
 * The tool groups (PRD v2.5 section 5.1, #514), a stable named set: a coach starts with some loaded, and `useTools`
 * loads another. Every tool is in one group, but `handOver`, which any coach whose list names it has.
 */
export const TOOL_GROUPS = {
  profile: [
    'profileStatus',
    'listFacts',
    'proposeFact',
    'proposeEdit',
    'proposeCredential',
    'proposeCareerBreak',
    'setDirection',
    'privacyFacts'
  ],
  jobs: ['listJobs', 'getJob', 'shortlist', 'suggestRoles'],
  fit: ['getFitRead', 'assessFit', 'recruiterFlags', 'proposeBridge'],
  resume: ['writeResume', 'explainLine', 'leaveOut', 'writeLinkedInEdits'],
  interview: ['prepSheet', 'interviewPrep', 'mockInterview', 'buildStory', 'listStories'],
  network: ['listContacts', 'proposeContact', 'proposeInteraction', 'saveOutreachPlan'],
  learn: ['skillMap', 'gapsAcrossJobs', 'savePlan'],
  offers: ['compareOffers', 'draftOfferReply'],
  plans: ['firstWeekPlan', 'firstNinetyDays', 'routes'],
  drafts: ['draftMessage', 'draftPitch'],
  browser: ['readResume', 'readLink', 'readPosting', 'batchRead']
} as const satisfies Record<CoachToolGroup, readonly string[]>

export type ToolGroup = keyof typeof TOOL_GROUPS
export const GROUP_NAMES = Object.keys(TOOL_GROUPS) as ToolGroup[]
/** Tools in no group: offered whenever the coach's list names them. */
export const ALWAYS = ['handOver']
/** The meta-tool that loads another group the coach may use. */
export const USE_TOOLS = 'useTools'

/** The groups a conversation of this type starts with, beside the coach's own. */
const STARTS: Record<ConversationType, ToolGroup[]> = {
  topic: ['profile', 'jobs', 'plans'],
  job: ['jobs', 'fit', 'resume', 'drafts']
}

/**
 * The tools that read fetched or pasted text (the browser group). `readLink`, `readPosting` and `batchRead` start from
 * the person's paste, the button they pressed or links in their own words (ai/chat.ts), so a typed question with none
 * of these doesn't get them.
 */
const FETCHING: readonly string[] = TOOL_GROUPS.browser

/**
 * Once the person has accepted a job (#361), `firstNinetyDays` is offered and a tool whose time is over is not: the
 * First-week plan in a topic conversation, the recruiter flags in the accepted job's conversation.
 */
const STARTED: Record<ConversationType, string> = { topic: 'firstWeekPlan', job: 'recruiterFlags' }

interface Offer {
  /** False when nothing was pasted and no button pressed: the browser group is neither loaded nor loadable. */
  fetching?: boolean
  /** Set when a job is Accepted: in a topic conversation any job, in a job's conversation that job. */
  started?: boolean
}

/** The groups a turn starts with: the type's, the coach's own, the browser when it may fetch, plans once started. */
export function startGroups(
  type: ConversationType,
  own: readonly ToolGroup[] = [],
  { fetching = true, started }: Offer = {}
): ToolGroup[] {
  const extra: ToolGroup[] = [...(fetching ? (['browser'] as const) : []), ...(started ? (['plans'] as const) : [])]
  return [...new Set([...STARTS[type], ...own, ...extra])]
}

/** The groups a coach may load with `useTools`: each that holds a tool on its list. */
export function groupsAllowed(coach: readonly string[], { fetching = true }: Offer = {}): ToolGroup[] {
  return GROUP_NAMES.filter(
    (g) => (fetching || g !== 'browser') && TOOL_GROUPS[g].some((n: string) => coach.includes(n))
  )
}

/**
 * The tools a turn offers: those in its loaded groups (by default the type's start groups) that are also in the coach's
 * own list (docs/specs/coaches.md). The coach's list filters every tool; without one, the groups' tools.
 */
export function toolsFor(
  type: ConversationType,
  o: Offer & { coach?: readonly string[]; groups?: readonly ToolGroup[] } = {}
): Tool<any, any>[] {
  const fetching = o.fetching ?? true
  const groups = o.groups ?? startGroups(type, [], o)
  const names = [...new Set([...ALWAYS, ...groups.flatMap((g) => TOOL_GROUPS[g])])].filter(
    (n) =>
      (fetching || !FETCHING.includes(n)) &&
      (o.started ? n !== STARTED[type] : n !== 'firstNinetyDays') &&
      (!o.coach || o.coach.includes(n))
  )
  return names.map((n) => TOOLS[n])
}

/** `useTools` in the shape `sample` takes, naming the groups it may load now, each with the coach's tools in it. */
export function loaderTool(loadable: readonly ToolGroup[], coach: readonly string[]): ChatTool {
  const each = loadable.map((g) => `${g} (${TOOL_GROUPS[g].filter((n: string) => coach.includes(n)).join(', ')})`)
  return {
    name: USE_TOOLS,
    description: `Loads another group of tools for this message. Groups you may load: ${each.join('; ')}.`,
    inputSchema: {
      type: 'object',
      properties: { group: { type: 'string', enum: [...loadable] } },
      required: ['group']
    }
  }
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
