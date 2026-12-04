import type { Tier } from '../runtime/types'

// The model policy table (PRD v2.1 sections 11.3 and 12, #324): the tier each Claude call runs at, and the evidence for
// it. Tasks and tools read their tier from here; no tier is written as a literal anywhere else in ai/. Model ids are
// never chosen here: the runtime passes tiers only. The rule for moving a row is in docs/specs/eval.md ("Changing a
// tier").

interface PolicyRow {
  /** Null for a tool that runs by code and calls no Claude. */
  tier: Tier | null
  /** The eval case or baseline that justifies the tier, or "none yet". */
  evidence: string
}

export const POLICY = {
  // Tasks (ai/tasks/)
  readResume: {
    tier: 'default',
    evidence: 'none yet: owner eval of readResume against fixtures/ai (docs/specs/eval.md)'
  },
  readLink: { tier: 'default', evidence: 'none yet: shares readResume’s schema and rules' },
  readPosting: { tier: 'default', evidence: 'none yet: owner eval of readPosting on fixtures/postings' },
  assessFit: {
    tier: 'complex',
    evidence: 'eval: paired personas, docs/specs/eval.md "The eval the owner runs" (#315)'
  },
  writeResume: { tier: 'complex', evidence: 'none yet: line rules in honesty.md gate every line' },
  writeLinkedInEdits: { tier: 'complex', evidence: 'none yet: same line rules as writeResume' },
  // 2.0b (#327, #329, #333)
  chatTurn: { tier: 'default', evidence: 'none yet: chat eval set (#346)' },
  mockFeedback: {
    tier: 'quick',
    evidence: 'none yet: short points on one answer, each checked; chat.mock.test.tsx (#355)'
  },
  secondOpinion: { tier: 'quick', evidence: 'none yet: red-team case "Helped with the migration" (#329, #347)' },
  // 2.0b coaching (M7)
  suggestBridge: { tier: 'default', evidence: 'none yet: red-team cases in honesty/redteam.test.ts (#336)' },
  wordDraft: {
    tier: 'default',
    evidence: 'none yet: recruiter and hiring-manager personas judge three sample drafts (#344)'
  },
  prepSheet: { tier: 'default', evidence: 'none yet: recruiter persona review of three sample sheets (#338)' },
  draftPitch: { tier: 'default', evidence: 'none yet: "would a reader act on it?" sample in the chat eval (#337)' },
  // 2.5 network (M17)
  rankWeek: { tier: 'quick', evidence: 'none yet: orders code-picked steps; each why checked by keepWhy (#526)' },
  // 2.5 learn (M18)
  explainTopics: {
    tier: 'quick',
    evidence: 'none yet: words code-ranked topics; each why checked by keepTopicWhy (#532)'
  },
  // Tools (ai/tools/, #326). A generating tool runs its task, so it takes the task's row above; the rest run by code
  // and call no Claude, so they have no tier.
  batchRead: { tier: null, evidence: 'code only: no Claude call' },
  draftMessage: { tier: 'default', evidence: 'runs wordDraft for a referral ask or follow-up (#344)' },
  explainLine: { tier: null, evidence: 'code only: no Claude call' },
  firstWeekPlan: { tier: null, evidence: 'code only: no Claude call' },
  gapsAcrossJobs: { tier: null, evidence: 'code only: no Claude call' },
  getFitRead: { tier: null, evidence: 'code only: no Claude call' },
  getJob: { tier: null, evidence: 'code only: no Claude call' },
  buildStory: { tier: null, evidence: 'code only: no Claude call' },
  compareOffers: { tier: null, evidence: 'code only: no Claude call' },
  draftOfferReply: { tier: null, evidence: 'code only: no Claude call' },
  handOver: { tier: null, evidence: 'code only: no Claude call' },
  interviewPrep: { tier: null, evidence: 'code only: no Claude call' },
  listStories: { tier: null, evidence: 'code only: no Claude call' },
  mockInterview: { tier: null, evidence: 'starts a card; its feedback runs mockFeedback (#355)' },
  leaveOut: { tier: null, evidence: 'code only: no Claude call' },
  listContacts: { tier: null, evidence: 'code only: no Claude call' },
  listFacts: { tier: null, evidence: 'code only: no Claude call' },
  listJobs: { tier: null, evidence: 'code only: no Claude call' },
  privacyFacts: { tier: null, evidence: 'code only: no Claude call' },
  profileStatus: { tier: null, evidence: 'code only: no Claude call' },
  proposeBridge: { tier: 'default', evidence: 'runs suggestBridge (#336)' },
  proposeCareerBreak: { tier: null, evidence: 'code only: no Claude call' },
  proposeContact: { tier: null, evidence: 'code only: no Claude call' },
  proposeInteraction: { tier: null, evidence: 'code only: no Claude call' },
  proposeCredential: { tier: null, evidence: 'code only: no Claude call' },
  proposeEdit: { tier: null, evidence: 'code only: no Claude call' },
  proposeFact: { tier: null, evidence: 'code only: no Claude call' },
  recruiterFlags: { tier: null, evidence: 'code only: no Claude call' },
  routes: { tier: null, evidence: 'code only: no Claude call' },
  firstNinetyDays: { tier: null, evidence: 'code only: no Claude call' },
  saveOutreachPlan: { tier: null, evidence: 'code only: no Claude call' },
  savePlan: { tier: null, evidence: 'code only: no Claude call' },
  setDirection: { tier: null, evidence: 'code only: no Claude call' },
  shortlist: { tier: null, evidence: 'code only: no Claude call' },
  skillMap: { tier: null, evidence: 'code only: no Claude call' },
  suggestRoles: { tier: null, evidence: 'code only: no Claude call' }
} as const satisfies Record<string, PolicyRow>

export type PolicyName = keyof typeof POLICY
/** A row that calls Claude, so has a tier. */
type ClaudeRow = { [K in PolicyName]: (typeof POLICY)[K]['tier'] extends null ? never : K }[PolicyName]

/** The tier a task runs at, from the table. */
export const tierOf = (name: ClaudeRow): Tier => POLICY[name].tier
