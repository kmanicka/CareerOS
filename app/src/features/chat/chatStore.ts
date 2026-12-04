import { savedAgain, wasDeleted } from '../../domain/conversations'
import { localDay } from '../../domain/days'
import { createStore } from 'zustand/vanilla'
import { CAPABILITIES } from '../../workflows/capabilities'
import { AiError, aiNotice } from '../../ai/errors'
import {
  SPONSOR_ASKED,
  SPONSOR_KEY,
  WORK_KEY,
  batchQuestions,
  jobVerdict,
  openQuestions,
  type DealBreakerCheck
} from '../../domain/dealBreakers'
import { answerKey, gateKind, isDegreeAsk, softKey } from '../../domain/eligibility'
import { FitError, NO_PROFILE, usable } from '../../domain/profile'
import { titleOf } from '../../domain/targets'
import { checkChatSentence, checkClaims } from '../../honesty/claims'
import { ConflictError } from '../../model/errors'
import { newId } from '../../model/ids'
import {
  logInteraction as logLine,
  putBackContact,
  removeContact as removeContactAndLog,
  type RemovedContact
} from '../../model/network'
import type { Repo } from '../../model/repo'
import type {
  Block,
  CoachId,
  Contact,
  CareerBreak,
  Conversation,
  Direction,
  Draft,
  EligibilityAnswer,
  FirstWeekItem,
  FitRead,
  GateAnswer,
  Interviewer,
  MockTurn,
  HandoverBrief,
  Id,
  Message,
  NextStep,
  Notice,
  Offer,
  LearningPath,
  Plan,
  Rec,
  ReplyId,
  ResumeDoc,
  Review,
  Run,
  SentenceItem,
  Source,
  Story,
  Target
} from '../../model/types'
import { CONTACT_LIMITS, MAX_CONTACTS, MAX_CONVERSATIONS, MAX_MESSAGES, MAX_PASTE_BYTES } from '../../runtime/limits'
import type { AiReason, Runtime } from '../../runtime/types'
import { createRunner, type Outcome } from '../../workflows/runner'
import { StepFailed, type Workflow } from '../../workflows/workflow'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { jobChatHash } from '../../router'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED, batchReads, failedWhat } from '../messages'
import { keepAnswer, runFit, settleTarget } from '../fit'
import { createProfileStore, hasAliases, nameOf } from '../profile'
import { removeTarget } from '../targets'
import {
  ALREADY_HAVE,
  BATCH_ASK,
  BEFORE_FIT,
  CHECKING,
  GETTING_STARTED,
  JOB_GONE,
  JOB_HERE,
  NO_REQUIREMENTS_HERE,
  ONE_MORE,
  MORE_MUSTS,
  READING_JOB_LINK,
  READING_POSTING,
  READ_FAILED_HOW,
  READ_STOPPED,
  RUN_BUSY,
  batchDone,
  batchStopped,
  checkingThen,
  jobRead,
  stoppedAt,
  NEW_CONVERSATION,
  PASTE_TOO_LONG,
  PASTED_LINK_TITLE,
  PASTED_TEXT_TITLE,
  READING_LINK,
  READING_PASTE,
  REPLY_WORDS,
  BRIDGE_INTRO,
  BRIDGE_YOURS,
  DESCRIBE_IT,
  HANDS_ON,
  MAKE_PLAN,
  NO_COURSES,
  SAVED_YOURS,
  fieldOf,
  forGap,
  ALIASES_HOW,
  otherSpellingsLabel,
  sayRoleIn,
  TOO_MANY_CONVERSATIONS,
  TOO_MANY_MESSAGES,
  CONTACT_NEEDS,
  TOO_MANY_CONTACTS,
  contactSaved,
  reading,
  andMore,
  WORK_ASKED,
  CREDENTIAL_NEEDS_NAME,
  credentialSaved,
  BREAK_END_BAD,
  BREAK_SAVED,
  BREAK_START_BAD,
  RATE_LIMITED,
  WRITING,
  PITCH_INTRO,
  PITCH_TEMPLATE_NOTE,
  STOPPED,
  leftOut,
  PREP_INTRO,
  MOCK_DONE,
  OFFER_PROBLEMS,
  OFFER_REMOVED,
  OFFER_SAVED,
  NO_STORY_FACT,
  STORY_INTRO,
  MOCK_FEEDBACK,
  MOCK_FIXED,
  MOCK_STOPPED,
  MOCK_WAITING,
  STORY_CHANGED,
  STORY_SAVED,
  storyPartFails,
  checkBackStep
} from './copy'
import { cleanContact, type ContactFields } from '../../domain/contacts'
import { draftMessage as searchDraft } from '../../domain/drafts'
import { sameCompany, spellingsOf } from './drafts'
import type { BreakFields } from '../../domain/breaks'
import { offerRoles } from './facts'
import { labelOf } from '../../domain/labels'
import { tickPlan } from './plans'
import { pathFrom, tickStep } from '../../model/learning'
import { eachLogged, factDone, logActivity } from '../../state/activity'
import {
  START_ID,
  guidedEngine,
  welcomeOf,
  type CoachEngine,
  type JobRequest,
  type NewDoc,
  type OutBlock,
  type ReadRequest,
  type ReadResult,
  type Turn
} from './engine'
import { fitSentences, jobConversationOf, newJobConversation } from './job'
import { coachFrom } from './coaches'
import { mockQuestions, mockWorkflow } from './mockInterview'
import { runTask } from '../../ai/task'
import { rankFacts } from '../../ai/context'
import { mockFeedback } from '../../ai/tasks/mockFeedback'
import { buildStory, checkStory } from '../../honesty/stories'
import { OFFER_TERMS, offerProblem } from '../../domain/offers'
import { INTERVIEWER_CARES, definitionOf, loadCoaches, storedCoaches } from '../coaches'
import { toolDone, toolStep } from './toolSteps'
import { announce } from '../../ui'
import { chatFlag, coachState, type CoachMode } from './mode'
import { BREAK_RULES, DISTRESS_RULES, LONG_SEARCH_RULE, QUIET_RULES, cardBlocks, claudeReply } from './claude'
import { countsThings, onBreak } from '../../domain/pace'
import { longSearch, wellbeingOf } from './wellbeing'
import { TOOLS, type CardRef } from '../../ai/tools'
import { wordingFor } from '../../ai/tools/draftMessage'
import type { Claim } from '../../honesty/claims'
import { gapsAcross } from './skill'
import { READ_JOBS, jobsOf, readJobsWorkflow, readOneJob as readOne, type JobInput } from './readJobs'

export interface ChatState extends AsyncSlice {
  /** The conversation shown. A new one is a draft that is saved with the first thing the person does. */
  conv: Conversation | null
  /** How the coach answers here, chosen once per load (#334). */
  mode: CoachMode
  /** The flag is on but Claude-written replies can't run here, or stopped mid-conversation: say so, once (#334). */
  modeNotice: boolean
  /** Why set replies, when known at load: a diagnostics reason code, shown with the notice (#512). */
  modeWhy?: AiReason
  saved: boolean
  /** The address named a conversation that isn't stored. */
  missing: boolean
  loadError: boolean
  records: Rec[]
  /** The career breaks the person recorded: Things a reader may ask about reads their labels and dates. */
  breaks: CareerBreak[]
  /** The name of each source, for the cards that point at one. */
  sources: Map<string, string>
  /** The kind of each source, which the First-week plan reads ("Add your resume" is done with a resume or LinkedIn). */
  sourceKinds: Source['kind'][]
  showChecks: boolean
  /** How the composer sends (Settings, #215). */
  sendKey: 'enter' | 'ctrl-enter'
  /** When a screen reader hears a Claude-written reply: once it is complete, or sentence by sentence (#345). */
  hear: 'complete' | 'as-it-arrives'
  /**
   * The Claude-written message whose sentences were each said as they arrived (#345): the log doesn't say it again.
   */
  silent: Id | null
  /**
   * While a reply heard as it arrives is being written and stored (#449): the log says nothing, so the stored message
   * is never read a second time in the moment before `silent` names it.
   */
  hushed: boolean
  /** Quieter mode, and whether a break is on (#343). */
  quiet: boolean
  onBreak: boolean
  /** What the person said they want and won't accept, as the fit read uses it; null until answered or skipped. */
  direction: Direction | null
  /** The notice period the person gave before 2.5 (prefs), as screen prep shows it. */
  noticePeriod?: Notice
  /** The jobs the conversation's cards point at, their latest fit reads, and what the person said about must-haves. */
  targets: Map<Id, Target>
  fits: Map<Id, FitRead>
  answers: EligibilityAnswer[]
  /** The contacts the person added. */
  contacts: Contact[]
  /** The plans and drafts the cards point at, by id. */
  plans: Map<Id, Plan>
  /** Learning paths, by id: a path card's own, and the paths learning plans became (#530). */
  paths: Map<Id, LearningPath>
  /** Saved interview stories (#354) and offers (#358), by id. */
  stories: Map<Id, Story>
  offers: Map<Id, Offer>
  drafts: Map<Id, Draft>
  /** The person's welcome answer in Getting started, which the way in reads in a job's conversation (#308). */
  welcomeAnswer: ReplyId | null
  /** Contacts removed from a card in this session, which Undo can put back. */
  removedContacts: Map<Id, Contact>
  /** Credentials removed from a Credential card in this session, with the review each had, which Undo puts back. */
  removedFacts: Map<Id, Review>
  /** Jobs removed from a Job card in this session, with their titles, which Undo can put back. */
  undoable: Map<Id, string>
  /** The address named a job that isn't stored. */
  missingJob: boolean
  /** The step a read is on, for the status line; null when no read is running. */
  step: string | null
  /** The checked sentences of the Claude-written reply being written (#335), shown as they pass; null otherwise. */
  live: Claim[] | null
  /** What the reply being written has done so far, in the past tense (#517): the trail under it. */
  trail: string[]
  /** A read that can be stopped is running. */
  stoppable: boolean
  /** The runs started from this conversation, by id, which their cards draw live (model/runs.ts). */
  runs: Map<Id, Run>
  load(): Promise<void>
  /** Reads the records again, so chips show what is stored now. */
  reloadRecords(): Promise<void>
  /** Sends what the person wrote: their own words and anything pasted. False when it was not sent. */
  send(blocks: Block[]): Promise<boolean>
  /** Sends a suggested message. */
  ask(id: ReplyId): Promise<void>
  pick(messageId: string, reply: ReplyId): Promise<void>
  /**
   * A next step pressed (#516): its list locks with the step marked, and the step comes back for the screen to run.
   * Null when it can't be picked: the coach is busy, the list is already picked, or it isn't the last message.
   */
  pickNext(messageId: Id, step: number): Promise<NextStep | null>
  /** Do this in Claude chat (#517): the coach adds the card with the prompt to copy. */
  handOff(prompt: string): Promise<void>
  attach(file: File): Promise<void>
  switchCoach(coach: CoachId): Promise<void>
  rename(title: string): Promise<boolean>
  setShowChecks(on: boolean): Promise<void>
  /** Facts found: confirm, reject, or bring back rejected facts (as unconfirmed). They save as on Profile. */
  confirmFacts(ids: Id[]): Promise<boolean>
  rejectFact(id: Id): Promise<boolean>
  bringBack(ids: Id[]): Promise<boolean>
  /** Ticks or unticks an item of the First-week plan in this message; the tick is saved with the conversation. */
  setPlanItem(messageId: Id, item: FirstWeekItem, done: boolean): Promise<void>
  /** "I'm safe": the support card in this message folds away; its lines stay reachable. */
  dismissWellbeing(messageId: Id): Promise<void>
  saveDirection(d: Direction): Promise<boolean>
  /** Deal-breakers first (PRD 9.9), a question when one is unknown, then the fit read; all into this conversation. */
  readFit(targetId: Id): Promise<void>
  /** The person's answer to a Question for you card, kept for every job; then the fit read goes on, if it was waiting. */
  answer(messageId: Id, targetId: Id, check: DealBreakerCheck | 'must', key: string, answer: GateAnswer): Promise<void>
  /**
   * Getting started's work permit questions (PRD 6.2, 9.9): kept with no job, under the keys the deal-breakers read,
   * so every job's fit read uses them and doesn't ask again.
   */
  keepWorkAnswer(check: 'work' | 'sponsor', answer: 'yes' | 'no'): Promise<void>
  /**
   * The person's answer about a gap of one job (PRD 9.7): whether their experience is usually accepted in place of a
   * degree, or which roles count toward years in a field. Kept for that job only; never sent to Claude.
   */
  gapAnswer(targetId: Id, requirementId: Id, answer: GateAnswer, roles?: Id[]): Promise<void>
  removeJob(targetId: Id): Promise<void>
  undoRemove(targetId: Id): Promise<void>
  /** The person answered a Hand-over card in this message: the card locks, then the chosen coach answers. */
  handover(messageId: Id, choice: 'switch' | 'stay'): Promise<void>
  /** An action on one gap of the Gaps across jobs card: describe the related fact in their words, or plan to learn it. */
  gapAction(action: 'describe' | 'plan', key: string): Promise<void>
  /** Saves the person's words on a Bridge wording card through the profile's own path: null when saved, else why not. */
  saveBridge(messageId: Id, text: string): Promise<string | null>
  /** Aims for a role from a Roles that fit card: saves it as the role wanted, keeping what the person won't accept. */
  aimFor(messageId: Id, title: string): Promise<boolean>
  dismissRoles(messageId: Id): Promise<void>
  dismissBridge(messageId: Id): Promise<void>
  /** A role's "Say this in <field> words?" on the Bridge offer: a Your words card for that role, with no gap. */
  bridgeRole(messageId: Id, recordId: Id): Promise<void>
  /** Not now on the Bridge offer: it folds to one line. */
  dismissBridgeOffer(messageId: Id): Promise<void>
  /** Ticks or unticks a step of a learning plan; the tick is saved with the conversation. */
  setPlanStep(messageId: Id, step: number, done: boolean): Promise<void>
  /** Removes a learning plan, or brings it back. */
  removePlan(messageId: Id, removed: boolean): Promise<void>
  /** Ticks or unticks a step of a learning path, the same saved change as a tick in Learn and on Today (#530). */
  setPathStep(pathId: Id, stepId: string, done: boolean): Promise<void>
  /** Saves the contact a Contact card proposed, with any changes the person made: null when saved, else why not. */
  addContact(messageId: Id, fields: ContactFields): Promise<string | null>
  /** Changes a saved contact: null when saved, else why not. */
  updateContact(id: Id, fields: ContactFields): Promise<string | null>
  removeContact(id: Id): Promise<void>
  undoRemoveContact(id: Id): Promise<void>
  dismissContact(messageId: Id): Promise<void>
  /** The Log card (#525): saves what it read to the network log, which updates the contact's Last contact; or not. */
  logInteraction(messageId: Id): Promise<void>
  dismissInteraction(messageId: Id): Promise<void>
  /**
   * The Credential card (PRD 6.5), through the profile store: saves the "Add a credential" form (null when saved, else
   * why not), closes it unsaved, removes the credential (it is rejected, so it can come back) and puts it back.
   */
  addCredential(messageId: Id, values: Record<string, string>): Promise<string | null>
  dismissCredential(messageId: Id): Promise<void>
  removeCredential(id: Id): Promise<void>
  undoRemoveCredential(id: Id): Promise<void>
  /**
   * Name aliases (PRD 6.5): "Other spellings" on a role, school or credential in Facts found adds a card for that record,
   * unless one is in the conversation already. `setAliases` saves its list through the profile store's own rules (null
   * when saved, else why not).
   */
  offerAliases(recordId: Id): Promise<void>
  setAliases(recordId: Id, aliases: string[]): Promise<string | null>
  /** Career breaks removed from a Career break card in this session, which Undo puts back. */
  removedBreaks: Map<Id, CareerBreak>
  /**
   * The Career break card (PRD 6.5): saves the "Add a career break" form, or changes a saved break (null when saved, else
   * why not), closes the form unsaved, removes a break and puts it back. Dates are checked as Profile checks them.
   */
  addBreak(messageId: Id, f: BreakFields): Promise<string | null>
  /** Saves a Story card's draft as a story (#354). Words for the person when it can't. */
  saveStory(messageId: Id): Promise<string | null>
  /** Changes a saved story's parts; each part that rests on facts is checked again. Words for the person when it fails. */
  editStory(storyId: Id, parts: Story['parts']): Promise<string | null>
  /** Removes a saved story; Undo puts it back while the conversation is open. */
  removeStory(messageId: Id): Promise<void>
  undoRemoveStory(messageId: Id): Promise<void>
  /** The person's answer to one question of a mock interview (#355): kept in the card, then feedback is written. */
  answerMock(messageId: Id, turn: number, text: string): Promise<void>
  /** Ends a mock interview; its answers and feedback so far are kept. */
  stopMock(messageId: Id): Promise<void>
  /** From a Prep card (#356): a story for one requirement, or a mock interview for the job. */
  prepStory(targetId: Id, requirementId: Id): Promise<void>
  prepPractise(targetId: Id, interviewer: Interviewer): Promise<void>
  /** On a First 90 days card (#361): Save this plan writes it as a plan of kind first-90; then its ticks. */
  saveFirst90(messageId: Id): Promise<void>
  setFirst90Step(messageId: Id, step: string, done: boolean): Promise<void>
  /** On an Outreach plan card (#357): the step shown now is done, or the person passes on it; saved as a plan. */
  /**
   * Done or Not this one on an outreach step. Done on an ask may carry a day to check back ('YYYY-MM-DD', #474): it is
   * saved on the job as its date and its next step, and the plan skips the job until then. A step that starts from a
   * person (#475) has no job: Done or Not this one finishes it.
   */
  outreachMark(
    messageId: Id,
    step: { targetId?: Id; way: string; contactId?: Id },
    as: 'done' | 'pass',
    checkBackOn?: string
  ): Promise<void>
  /** Saves an offer from an Add an offer card (#358, #509). Words for the person when it can't. */
  saveOffer(
    messageId: Id,
    fields: Pick<
      Offer,
      'company' | 'role' | 'targetId' | 'items' | 'level' | 'refreshers' | (typeof OFFER_TERMS)[number]
    >
  ): Promise<string | null>
  dismissOffer(messageId: Id): Promise<void>
  /** Opens a form for an existing offer, or a new one. */
  offerForm(offerId?: Id): Promise<void>
  removeOffer(offerId: Id): Promise<void>
  undoRemoveOffer(offerId: Id): Promise<void>
  /**
   * The draft for the step shown now: a referral ask, a "who do you know?" note, an informational ask, or a note about
   * the search to a contact (#475).
   */
  outreachDraft(messageId: Id, step: { targetId?: Id; way: string; contactId?: Id }): Promise<void>
  updateBreak(id: Id, f: BreakFields): Promise<string | null>
  dismissBreak(messageId: Id): Promise<void>
  removeBreak(id: Id): Promise<void>
  undoRemoveBreak(id: Id): Promise<void>
  /** A draft sentence waiting on an unconfirmed fact: the person leaves it out (by its key). */
  leaveOut(messageId: Id, key: string): Promise<void>
  /** The person's edit of a draft's whole text, or null to go back to the draft as code built it. */
  editDraft(messageId: Id, text: string | null): Promise<void>
  /** What only the person can say on a follow-up: the day they applied, or one new thing in their words. */
  answerDraft(messageId: Id, field: 'appliedOn' | 'newThing', value: string): Promise<void>
  /** The person copied a draft: the day is kept, so Today can offer a follow-up later (#210). */
  draftCopied(messageId: Id): Promise<void>
  /** Deletes one message (PRD 6.7); the message and its place, for Undo, or null when nothing was deleted. */
  deleteMessage(messageId: Id): Promise<{ msg: Message; at: number } | null>
  /** Undo: puts a deleted message back where it was. */
  restoreMessage(removed: { msg: Message; at: number }): Promise<void>
  /** The person's own explanation of a flag, or null to remove it. */
  saveFlagNote(messageId: Id, key: string, text: string | null): Promise<void>
  stop(): void
  /** Quieter mode on or off (#343). */
  setQuiet(on: boolean): Promise<void>
  /** Take a break until a day or until picked up ('open'), or null to pick up again (#343). */
  setBreak(until: string | null): Promise<void>
  /** "Try again" on a Claude-written reply that failed (#335): asks again for the message before it. */
  retry(messageId: Id): Promise<void>
  /**
   * Continues a run that stopped partway (its Continue card), reading only what it hadn't. A run of an older version
   * starts again instead, over what it hadn't finished.
   */
  continueRun(runId: Id): Promise<void>
  /** "Leave it": the run ends where it stopped, keeping what it read. */
  leaveRun(runId: Id): Promise<void>
  /** What the coach's first message would be, for a conversation that has none yet. */
  welcome(): Block[]
  /** The starter prompts for a conversation that has none yet. */
  suggestions(): ReplyId[]
}

export interface ChatOptions {
  /** A conversation id, or null for a new one. */
  id: string | null
  /** Getting started: the first-run conversation, stored under START_ID. `id` is not used. */
  start?: boolean
  /** Who a new conversation starts with. */
  coach: CoachId
  engine?: CoachEngine
  /** Called once a new conversation is first saved, so the address can name it. */
  onCreated?: (id: string) => void
  /** Opens another screen. */
  go?: (hash: string) => void
  /** Puts the person in the composer. */
  focus?: () => void
  /** The conversation about this job: opened if there is one, else started and saved at once (one per job). */
  job?: Id
  /** With `job`: read its fit once it is open. */
  fitOnOpen?: boolean
  /** With `job`: draft a follow-up once it is open, as "Draft a follow-up" does. */
  followUpOnOpen?: boolean
  /** With `job`: show Things a reader may ask about once it is open. */
  flagsOnOpen?: boolean
  /** With `job`: draft the referral ask once it is open, as "Draft a referral ask" does. */
  referralOnOpen?: boolean
  /** A new conversation: draft a note about the search to this contact once it is open (This week, #526). */
  noteOnOpen?: Id
  /** Today, for counting years from dates. */
  today?: () => Date
  /** The chat flag (#272): with it on, and chat available here, Claude answers the person's own words (#515). */
  chat?: boolean
}

const now = () => new Date().toISOString()
/** The person's own typed words in a message, never its pasted blocks. */
const wordsOf = (m: Message) =>
  m.blocks
    .flatMap((b) => (b.kind === 'words' ? [b.text] : []))
    .join(' ')
    .trim()
const hasPaste = (m: Message) => m.blocks.some((b) => b.kind === 'pasted')
/** The facts whose name Facts found offers other spellings for (PRD 6.5): a role's organisation, a school, a credential. */
/** A note about the search to one contact (#475): no job, and the facts chosen once by draftFacts. */
const searchNote = (contactId: Id, records: Rec[]) => searchDraft({ kind: 'search', targetId: '', contactId, records })
const OFFERS_ALIASES: Rec['kind'][] = ['position', 'education', 'credential']
const bytes = (t: string) => new TextEncoder().encode(t).length

/**
 * The brief a coach that joins by a hand-over gets (docs/specs/coaches.md): the conversation's job, and the records
 * the coaches' sentences cited so far, newest first, at most 30. Never a sentence of the transcript.
 */
function briefOf(conv: Conversation): HandoverBrief {
  const cited: Id[] = []
  for (const m of [...conv.messages].reverse())
    if (m.from === 'coach')
      for (const b of m.blocks)
        if (b.kind === 'sentences')
          for (const s of b.items) for (const id of s.facts) if (!cited.includes(id)) cited.push(id)
  return {
    ...(conv.topic.kind === 'job' ? { targetId: conv.topic.targetId } : {}),
    recordIds: cited.slice(0, 30)
  }
}

/** A title made by code from the first thing the person sent: their first words, the file's name, or the kind of paste. */
/** Titles code gave a conversation from what was pasted, which a job's own name replaces. */
const GENERIC_TITLES = new Set<string>([PASTED_LINK_TITLE, PASTED_TEXT_TITLE])

function titleFrom(blocks: Block[]): string | null {
  for (const b of blocks) {
    if (b.kind === 'words') {
      const one = b.text.replace(/\s+/g, ' ').trim()
      if (one.length <= 48) return one
      const cut = one.slice(0, 48)
      return `${cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : 48)}…`
    }
    if (b.kind === 'file') return b.name
    if (b.kind === 'pasted') return b.as === 'link' ? PASTED_LINK_TITLE : PASTED_TEXT_TITLE
  }
  return null
}

export function createChatStore(repo: Repo, rt: Runtime, opts: ChatOptions) {
  const engine = opts.engine ?? guidedEngine
  let reader: ReturnType<typeof createProfileStore> | null = null
  const id = opts.start ? START_ID : opts.id
  // What removing each contact took with it (its log lines, its place on events), for Undo.
  const removedWith = new Map<Id, RemovedContact>()

  return createStore<ChatState>()((set, get) => {
    const readRecords = async () => {
      const [records, sources, breaks] = await Promise.all([
        repo.records.all(),
        repo.sources.all(),
        repo.careerBreaks.all()
      ])
      set({
        records,
        breaks,
        sources: new Map(sources.map((x) => [x.id, x.name])),
        sourceKinds: sources.map((x) => x.kind)
      })
    }
    /**
     * Every saved job, the latest fit read of each, and the answers about must-haves: the cards point at some jobs, and
     * the Skill coach works across all of them.
     */
    const readJobs = async () => {
      const [all, reads, answers] = await Promise.all([repo.targets.all(), repo.fitReads.all(), repo.answers()])
      const fits = new Map<Id, FitRead>()
      for (const f of reads) {
        const had = fits.get(f.targetId)
        if (!had || f.createdAt > had.createdAt) fits.set(f.targetId, f)
      }
      set({ targets: new Map(all.map((t) => [t.id, t])), fits, answers })
    }
    const refresh = async () => {
      const [prefs, direction, contacts, plans, drafts, start, , stories, offers, , paths] = await Promise.all([
        repo.prefs(),
        repo.direction(),
        repo.contacts.all(),
        repo.plans.all(),
        repo.drafts.all(),
        id === START_ID ? null : repo.chats.get(START_ID).catch(() => null),
        readRecords(),
        repo.stories.all(),
        repo.offers.all(),
        loadCoaches(repo),
        repo.learningPaths.all()
      ])
      set({
        showChecks: prefs.showChecks,
        sendKey: prefs.sendKey ?? 'enter',
        quiet: !!prefs.quiet,
        onBreak: onBreak(prefs, localDay(today())),
        hear: prefs.hear ?? 'complete',
        direction,
        noticePeriod: prefs.notice,
        contacts,
        plans: new Map(plans.map((x) => [x.id, x])),
        paths: new Map(paths.map((x) => [x.id, x])),
        drafts: new Map(drafts.map((x) => [x.id, x])),
        stories: new Map(stories.map((x) => [x.id, x])),
        offers: new Map(offers.map((x) => [x.id, x])),
        welcomeAnswer: welcomeOf(start)
      })
      await readJobs()
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    /** The coach who answers next. A stored Skill coach conversation is answered by the Career coach in 2.0 (#304). */
    const speaker = (): CoachId => coachFrom(get().conv?.coach ?? opts.coach)
    const engineCtx = () => ({
      coach: speaker(),
      records: get().records,
      conv: get().conv,
      targets: get().targets,
      fits: get().fits,
      answers: get().answers,
      contacts: get().contacts,
      drafts: get().drafts,
      direction: get().direction,
      welcome: get().welcomeAnswer,
      chat: get().mode === 'chat',
      today: today()
    })

    /** New plans and drafts in coach messages not saved yet, by message id: saved just before their message. */
    const unsaved = new Map<Id, ({ id: Id; at: string } & NewDoc)[]>()

    /**
     * A coach message, with every sentence run through the claim check before it can be stored. A new plan or draft
     * becomes a card that points at it, and is saved with the message (see commit).
     */
    const fromCoach = (coach: CoachId, blocks: OutBlock[]): Message => {
      const records = get().records
      const id = newId('msg')
      const at = now()
      const docs: ({ id: Id; at: string } & NewDoc)[] = []
      const msg: Message = {
        id,
        at,
        from: 'coach',
        coach,
        blocks: blocks.flatMap((b): Block[] => {
          if (b.kind === 'new-plan') {
            // A learning plan is made as a learning path (#530): Learn, Today and the card all draw that one path.
            if (b.plan.kind === 'learning') {
              const pathId = newId('path')
              docs.push({ ...b, id: pathId, at })
              return [{ kind: 'card', card: { type: 'path', pathId } }]
            }
            const planId = newId('plan')
            docs.push({ ...b, id: planId, at })
            return [{ kind: 'card', card: { type: 'first-week', planId } }]
          }
          if (b.kind === 'new-draft') {
            const draftId = newId('draft')
            docs.push({ ...b, id: draftId, at })
            return [{ kind: 'card', card: { type: b.draft.kind === 'pitch' ? 'pitch' : 'draft', draftId } }]
          }
          if (b.kind !== 'sentences') return [b]
          const checked = checkClaims(b.items, records)
          // A Claude-written block was checked by the chat rules already: its rules, and how it is shown, are kept.
          const leftOut = [...b.leftOut, ...checked.leftOut]
          if (!checked.items.length && !leftOut.length) return []
          return [
            {
              kind: 'sentences',
              ...checked,
              leftOut,
              ...(b.quiet ? { quiet: true as const } : {}),
              ...(b.by ? { by: b.by } : {})
            }
          ]
        })
      }
      if (docs.length) unsaved.set(id, docs)
      // A message Claude wrote any of keeps the definition it was written under (#352).
      const byClaude = msg.from === 'coach' && msg.blocks.some((x) => x.kind === 'sentences' && x.by === 'claude')
      return byClaude ? { ...msg, hash: definitionOf(coach, storedCoaches()).hash } : msg
    }

    /** Saves the new plans and drafts of these messages, each before the card that points at it is saved. */
    async function saveNew(conv: Conversation): Promise<void> {
      const madeIn = { id: conv.id, title: conv.title }
      for (const m of conv.messages) {
        for (const d of unsaved.get(m.id) ?? []) {
          const base = { id: d.id, madeIn, createdAt: d.at, updatedAt: d.at }
          if (d.kind === 'new-plan' && d.plan.kind === 'learning') {
            const companies = d.plan.targetIds.flatMap((t) => get().targets.get(t)?.company ?? [])
            const path = pathFrom(d.plan, companies, { id: d.id, at: d.at })
            const rev = await repo.learningPaths.put(path)
            set({ paths: new Map(get().paths).set(path.id, { ...path, rev }) })
          } else if (d.kind === 'new-plan') {
            const plan: Plan = { ...d.plan, ...base }
            const rev = await repo.plans.put(plan)
            set({ plans: new Map(get().plans).set(plan.id, { ...plan, rev }) })
          } else {
            const draft: Draft = { ...d.draft, ...base }
            const rev = await repo.drafts.put(draft)
            set({ drafts: new Map(get().drafts).set(draft.id, { ...draft, rev }) })
          }
        }
        unsaved.delete(m.id)
      }
    }

    /**
     * Saves the conversation with these messages added. A new conversation is saved first with the coach's welcome,
     * within the limits on conversations and messages. False when it was not saved (the notice or banner says why).
     */
    async function append(...msgs: Message[]): Promise<boolean> {
      const { conv, saved } = get()
      if (!conv) return false
      if (!saved && !(await roomForOne())) return false
      // Getting started holds its welcome already, so its replies can be picked before it is saved.
      const head = saved || conv.messages.length ? [] : [fromCoach(speaker(), engine.welcome(engineCtx()))]
      const messages = [...conv.messages, ...head, ...msgs]
      if (messages.length > MAX_MESSAGES) {
        set({ notice: TOO_MANY_MESSAGES })
        return false
      }
      const firstFromPerson = !saved || !conv.messages.some((m) => m.from === 'person')
      const person = msgs.find((m) => m.from === 'person')
      const title =
        conv.titleBy === 'app' && conv.id !== START_ID && conv.topic.kind === 'topic' && firstFromPerson && person
          ? (titleFrom(person.blocks) ?? conv.title)
          : conv.title
      const next: Conversation = { ...conv, title, messages, updatedAt: now() }
      return commit(next)
    }

    async function roomForOne(): Promise<boolean> {
      if ((await repo.chats.list()).length < MAX_CONVERSATIONS) return true
      set({ notice: TOO_MANY_CONVERSATIONS })
      return false
    }

    /** Saves the conversation with one card block changed, in the message that holds it. */
    /** The first card of this type in a message, if any. */
    const cardIn = (messageId: Id, type: string) => {
      const b = get()
        .conv?.messages.find((m) => m.id === messageId)
        ?.blocks.find((x) => x.kind === 'card' && x.card.type === type)
      return b?.kind === 'card' ? b : null
    }
    /** Offers removed in this conversation, so Undo can put them back. */
    const removedOffers = new Map<Id, Offer>()
    /** Stories removed in this conversation, by the message of their card, so Undo can put them back. */
    const removedStories = new Map<Id, Story>()

    async function changeCard(messageId: Id, change: (card: Block & { kind: 'card' }) => Block | null) {
      const conv = get().conv
      if (!conv || !get().saved) return
      let changed = false
      const messages = conv.messages.map((m) =>
        m.id !== messageId
          ? m
          : {
              ...m,
              blocks: m.blocks.map((b) => {
                if (b.kind !== 'card') return b
                const next = change(b)
                if (!next) return b
                changed = true
                return next
              })
            }
      )
      if (!changed) return
      // Shown at once, so a ticked box stays ticked while it saves; put back if the save fails.
      set({ conv: { ...conv, messages } })
      // A conflict has already shown the stored version: that one stays.
      if (!(await commit({ ...conv, messages, updatedAt: now() })) && get().conv?.rev === conv.rev) set({ conv })
    }

    /**
     * Saves one plan or draft changed from its card, shown at once and put back if the save fails. A conflict shows
     * the stored version, so the next change starts from it.
     */
    function changeDoc<T extends { id: Id; rev?: number; updatedAt: string }>(
      read: () => Map<Id, T>,
      write: (m: Map<Id, T>) => void,
      col: { get(id: Id): Promise<T | null>; put(d: T): Promise<number> }
    ) {
      return async (id: Id | undefined, change: (d: T) => T | null) => {
        const had = id ? read().get(id) : undefined
        const next = had && get().saved ? change(had) : null
        if (!had || !next) return false
        const show = (d: T) => write(new Map(read()).set(d.id, d))
        show(next)
        const ok = await runSave(ctx, async () => {
          try {
            const at = now()
            const rev = await col.put({ ...next, updatedAt: at })
            show({ ...next, updatedAt: at, rev })
          } catch (e) {
            if (e instanceof ConflictError) {
              const stored = await col.get(had.id)
              if (stored) show(stored)
            }
            throw e
          }
        })
        if (!ok && read().get(had.id) === next) show(had)
        return ok
      }
    }
    // Each says whether it saved; changePlan and changeDraft are the same, saying nothing.
    const savePlan = changeDoc<Plan>(
      () => get().plans,
      (plans) => set({ plans }),
      repo.plans
    )
    const saveDraft = changeDoc<Draft>(
      () => get().drafts,
      (drafts) => set({ drafts }),
      repo.drafts
    )
    const savePath = changeDoc<LearningPath>(
      () => get().paths,
      (paths) => set({ paths }),
      repo.learningPaths
    )
    const changePlan = async (...a: Parameters<typeof savePlan>) => void (await savePlan(...a))
    const changeDraft = async (...a: Parameters<typeof saveDraft>) => void (await saveDraft(...a))
    /** Ticks or unticks a plan step, then logs it once the plan is saved. */
    async function tickAndLog(id: Id | undefined, kind: Plan['kind'], part: string, done: boolean): Promise<void> {
      if (!(await savePlan(id, (p) => (p.kind === kind ? tickPlan(p, part, done, now()) : null)))) return
      await logActivity(repo, {
        kind: done ? 'plan-step-done' : 'plan-step-undone',
        ref: { collection: 'plans', id: id!, part }
      })
    }
    /** The plan or draft a card of this type in this message points at. */
    const docIn = (messageId: Id, type: 'first-week' | 'plan' | 'draft'): Id | undefined => {
      const msg = get().conv?.messages.find((m) => m.id === messageId)
      for (const b of msg?.blocks ?? []) {
        if (b.kind !== 'card') continue
        // A pitch is a document in the drafts collection too (#337): the draft actions reach it the same way.
        if (type === 'draft' && (b.card.type === 'draft' || b.card.type === 'pitch')) return b.card.draftId
        if (b.card.type !== type) continue
        if (b.card.type === 'first-week' || b.card.type === 'plan') return b.card.planId
      }
      return undefined
    }

    /** Writes to the records, then reads them again so every chip and card shows what is stored. */
    async function review(fn: () => Promise<void>): Promise<boolean> {
      const ok = await runSave(ctx, fn)
      await get().reloadRecords()
      return ok
    }

    async function commit(next: Conversation): Promise<boolean> {
      const wasSaved = get().saved
      // Deleted while a coach was working in it: the work ends here, unsaved.
      if (wasSaved && wasDeleted(next.id)) return false
      if (!wasSaved) savedAgain(next.id)
      const ok = await runSave(ctx, async () => {
        try {
          await saveNew(next)
          const rev = await repo.chats.save(next)
          set({ conv: { ...next, rev }, saved: true, notice: null })
        } catch (e) {
          // Saved in another window first: show that version, so the next save starts from it.
          if (e instanceof ConflictError) {
            const stored = await repo.chats.get(next.id)
            if (stored) set({ conv: stored, saved: true })
          }
          throw e
        }
      })
      if (ok && !wasSaved) opts.onCreated?.(next.id)
      return ok
    }

    async function runRead(read: ReadRequest | { kind: 'file'; file: File }): Promise<ReadResult> {
      // Quiet: the status line says the step and the log says what was found, so a screen reader hears each once.
      const profile = createProfileStore(repo, rt, { quiet: true })
      reader = profile
      set({
        step: read.kind === 'file' ? reading(read.file.name) : read.kind === 'link' ? READING_LINK : READING_PASTE,
        stoppable: read.kind === 'link'
      })
      try {
        const before = new Set((await repo.sources.all()).map((s) => s.id))
        const p = profile.getState()
        const ok =
          read.kind === 'file'
            ? await p.addFile(read.file)
            : read.kind === 'text'
              ? await p.addText(read.text)
              : await p.addLink(read.url)
        const after = profile.getState()
        if (!ok) {
          const text = after.notice?.text ?? null
          return text ? { text } : { text: null, stopped: true }
        }
        const added = (await repo.sources.all()).find((s) => !before.has(s.id))
        return { text: after.summary, ...(added ? { sourceId: added.id } : {}) }
      } catch {
        return { text: SAVE_FAILED }
      } finally {
        reader = null
        set({ step: null, stoppable: false })
      }
    }

    /** After a read: the records are read again, then the coach says what came of it, in one save. */
    async function finishRead(result: ReadResult): Promise<void> {
      await get().reloadRecords()
      const coach = speaker()
      await append(...engine.afterRead(result, engineCtx()).map((blocks) => fromCoach(coach, blocks)))
    }

    async function play(turn: Turn): Promise<void> {
      // With chat on, Claude writes what the guided engine would make from a template: the pitch, screen prep.
      const writes = get().mode === 'chat' ? claudeWrites(turn) : null
      if (writes) return writeWithClaude(writes, turn)
      return playGuided(get().mode === 'chat' ? await withWording(turn) : turn)
    }

    async function playGuided(turn: Turn): Promise<void> {
      const coach = speaker()
      if (turn.kind === 'go') {
        opts.go?.(turn.hash)
        return
      }
      if (turn.kind === 'say') {
        if (!(await append(fromCoach(coach, turn.blocks)))) return
        if (turn.after && 'go' in turn.after) opts.go?.(turn.after.go)
        else if (turn.after) opts.focus?.()
        return
      }
      if (turn.kind === 'job') {
        await readJobsFrom(turn.jobs)
        return
      }
      if (turn.kind === 'switch') {
        // The new coach joins (the divider says it sees this conversation) and answers at once; the next message is theirs.
        const conv = get().conv
        if (!conv) return
        set({ conv: { ...conv, coach: turn.coach } })
        const ok = await append(fromCoach(turn.coach, [{ kind: 'divider', coach: turn.coach }, ...turn.blocks]))
        const after = get().conv
        if (!ok && after) set({ conv: { ...after, coach: conv.coach } })
        return
      }
      await finishRead(await runRead(turn.read))
    }

    const fromPerson = (blocks: Block[]): Message => ({ id: newId('msg'), at: now(), from: 'person', blocks })
    const say = (...items: (string | SentenceItem)[]): Block => ({
      kind: 'sentences',
      items: items.map((i) => (typeof i === 'string' ? { text: i, facts: [] } : i)),
      leftOut: [],
      checkedAgainst: []
    })
    const card = (c: (Block & { kind: 'card' })['card']): Block => ({ kind: 'card', card: c })
    const coachSays = (...blocks: OutBlock[]) => append(fromCoach(speaker(), blocks))
    const today = () => opts.today?.() ?? new Date()

    let jobRun: AbortController | null = null
    let claudeRun: AbortController | null = null

    /** What the tools read beyond the store's own state: every source, career break and resume. */
    const toolData = async () => {
      const [sources, breaks, resumes, interactions, events] = await Promise.all([
        repo.sources.all(),
        repo.careerBreaks.all(),
        repo.resumes.all(),
        repo.interactions.all(),
        repo.events.all()
      ])
      return { sources, breaks, resumes, interactions, events }
    }

    /**
     * The tool Claude runs instead of a guided turn, when chat is on: the pitch (#337) and screen prep (#338), which the
     * guided engine makes from templates.
     */
    const claudeWrites = (turn: Turn): 'draftPitch' | 'prepSheet' | null => {
      if (turn.kind !== 'say') return null
      if (turn.blocks.some((b) => b.kind === 'new-draft' && b.draft.kind === 'pitch')) return 'draftPitch'
      if (turn.blocks.some((b) => b.kind === 'card' && b.card.type === 'screen-prep')) return 'prepSheet'
      return null
    }

    /** What a tool reads: the person's data as it is now, the runtime and Stop. */
    const toolCtx = async (signal: AbortSignal) => ({
      ...(await toolData()),
      records: get().records,
      targets: [...get().targets.values()],
      fits: get().fits,
      answers: get().answers,
      direction: get().direction,
      contacts: get().contacts,
      plans: [...get().plans.values()],
      paths: [...get().paths.values()],
      stories: [...get().stories.values()],
      offers: [...get().offers.values()],
      today: today(),
      rt,
      signal
    })

    /**
     * With chat on, a referral ask or follow-up the guided engine drafts gets Claude's wording of its sentences about the
     * person's work (#344), each checked; a slot that fails keeps the template's sentence.
     */
    async function withWording(turn: Turn): Promise<Turn> {
      if (turn.kind !== 'say') return turn
      const wordable = (b: OutBlock) =>
        b.kind === 'new-draft' && (b.draft.kind === 'referral' || b.draft.kind === 'follow-up')
      if (!turn.blocks.some(wordable)) return turn
      const ctl = new AbortController()
      claudeRun = ctl
      set({ step: WRITING, stoppable: true })
      try {
        const ctx = await toolCtx(ctl.signal)
        const blocks: OutBlock[] = []
        for (const b of turn.blocks) {
          if (b.kind !== 'new-draft' || !wordable(b)) {
            blocks.push(b)
            continue
          }
          const worded = await wordingFor(ctx, b.draft)
          blocks.push(Object.keys(worded).length ? { ...b, draft: { ...b.draft, worded, by: 'claude' as const } } : b)
        }
        return { ...turn, blocks }
      } catch {
        return turn
      } finally {
        claudeRun = null
        set({ step: null, stoppable: false })
      }
    }

    /**
     * A card Claude writes through its tool, checked by the tool: the pitch or screen prep. If Claude can't write it,
     * the tool falls back to code (the pitch's template), or the card shows only what code fills (screen prep); if the
     * tool fails outright, the guided turn plays.
     */
    async function writeWithClaude(name: 'draftPitch' | 'prepSheet', fallback: Turn): Promise<void> {
      const ctl = new AbortController()
      claudeRun = ctl
      set({ step: WRITING, stoppable: true })
      const conv = get().conv
      const jobId = conv?.topic.kind === 'job' ? conv.topic.targetId : undefined
      let card: CardRef | null = null
      try {
        const ctx = await toolCtx(ctl.signal)
        card = (await (name === 'draftPitch'
          ? TOOLS.draftPitch.run(ctx, jobId ? { targetId: jobId } : {})
          : TOOLS.prepSheet.run(ctx, { targetId: jobId ?? '' }))) as CardRef
      } catch {
        card = null
      } finally {
        claudeRun = null
        set({ step: null, stoppable: false })
      }
      const blocks = card ? cardBlocks([card], { records: get().records, targets: get().targets }, '') : []
      if (!blocks.length || ctl.signal.aborted) return void (await playGuided(fallback))
      const intro = name === 'draftPitch' ? PITCH_INTRO : PREP_INTRO
      const note = name === 'draftPitch' && card?.by !== 'claude' ? [say(PITCH_TEMPLATE_NOTE)] : []
      await coachSays(say(intro), ...blocks, ...note)
    }

    /**
     * A distress reply (#342): the guided engine's fixed acknowledgement first, then a few Claude sentences under the
     * wellbeing rules, in the same message, so the whole reply stays out of later prompts as a support reply does. If
     * Claude fails, or too much of its reply failed the check, the fixed reply stands alone. The support lines' button
     * stays; nothing Claude writes can remove it.
     */
    async function comfortWithClaude(msg: Message, fixed: Turn): Promise<void> {
      const conv = get().conv
      if (!conv || fixed.kind !== 'say') return playGuided(fixed)
      const ctl = new AbortController()
      claudeRun = ctl
      // The fixed acknowledgement is stored, shown and said before Claude is asked, in both modes (#449): someone who
      // has just said they feel hopeless hears it at once. Heard as it arrives, the log stays quiet and it is said here.
      const asItArrives = get().hear === 'as-it-arrives'
      if (asItArrives) set({ hushed: true })
      await playGuided(fixed)
      const ack = get().conv?.messages.at(-1)
      if (asItArrives)
        announce(fixed.blocks.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : [])).join(' '))
      set({ step: WRITING, stoppable: true, live: [] })
      held = []
      let reply
      try {
        reply = await claudeReply(
          rt,
          {
            conv,
            message: msg,
            records: get().records,
            direction: get().direction,
            targets: get().targets,
            fits: get().fits,
            bridgeTerms: [],
            mode: 'distress',
            extraRules: [...(longSearch(wordsOf(msg)) ? [LONG_SEARCH_RULE] : []), ...DISTRESS_RULES],
            tools: { ...(await toolData()), answers: [], contacts: [], plans: [], today: today() }
          },
          {
            enabled: true,
            signal: ctl.signal,
            onSentence: heard
          }
        )
      } catch {
        reply = null
      } finally {
        claudeRun = null
        set({ step: null, stoppable: false, live: null })
      }
      const comfort = reply?.blocks.filter((b) => b.kind === 'sentences') ?? []
      // Code's acknowledgement first, then Claude's sentences, then the support lines' button, in the one message the
      // acknowledgement started, so the whole reply stays out of later prompts.
      const at = fixed.blocks.findIndex((b) => b.kind === 'sentences') + 1
      const now_ = get().conv
      if (comfort.length && now_ && ack?.from === 'coach')
        await commit({
          ...now_,
          messages: now_.messages.map((m) =>
            m.id === ack.id ? { ...m, blocks: [...m.blocks.slice(0, at), ...comfort, ...m.blocks.slice(at)] } : m
          ),
          updatedAt: now()
        })
      const last = get().conv?.messages.at(-1)
      if (asItArrives && last?.from === 'coach') set({ silent: last.id })
      set({ hushed: false })
    }

    /** Words the person saved for their roles: allowed as words in a Claude-written sentence, never as evidence. */
    const bridgeTerms = () =>
      get().records.flatMap((r) =>
        r.kind === 'achievement' && r.bridgeOf ? [r.text] : r.kind === 'position' && r.plainTitle ? [r.plainTitle] : []
      )

    /**
     * The Career coach answers a message in its own words (#335): checked sentences show as they pass, cards come only
     * from tool results, and an error is a card with "Try again". A rate limit takes the person's message back out, so
     * it stays in the box. `again` is "Try again", whose message is already in the conversation either way.
     */
    async function answerWithClaude(msg: Message, again = false): Promise<boolean> {
      const conv = get().conv
      if (!conv) return false
      const ctl = new AbortController()
      claudeRun = ctl
      set({ step: WRITING, stoppable: true, live: [], trail: [], hushed: get().hear === 'as-it-arrives' })
      held = []
      // The tool running now: when the next round or tool starts, it joins the trail (#517).
      let tool: string | null = null
      // The links Claude asked to read as jobs (batchRead): a readJobs run, started once the reply is stored (#515).
      let batch = null as string | null
      let reply
      try {
        const { sources, breaks, resumes, interactions, events } = await toolData()
        reply = await claudeReply(
          rt,
          {
            conv,
            message: msg,
            records: get().records,
            direction: get().direction,
            targets: get().targets,
            fits: get().fits,
            bridgeTerms: bridgeTerms(),
            extraRules: [...(get().quiet ? QUIET_RULES : []), ...(get().onBreak ? BREAK_RULES : [])],
            tools: {
              sources,
              answers: get().answers,
              contacts: get().contacts,
              breaks,
              resumes,
              plans: [...get().plans.values()],
              paths: [...get().paths.values()],
              stories: [...get().stories.values()],
              offers: [...get().offers.values()],
              drafts: [...get().drafts.values()],
              interactions,
              events,
              today: today()
            }
          },
          {
            enabled: get().mode === 'chat',
            signal: ctl.signal,
            onSentence: heard,
            // A sentence the second opinion takes back was never said: it was held (#448).
            onRetract: (c) => {
              held = held.filter((x) => x !== c)
              set({ live: (get().live ?? []).filter((x) => x !== c) })
            },
            onStatus: (t) => {
              const done = tool ? toolDone(tool) : null
              tool = t
              set({
                step: t ? toolStep(t) : WRITING,
                ...(done && !get().trail.includes(done) ? { trail: [...get().trail, done] } : {})
              })
            },
            startRun: (text) => {
              batch = text
            }
          }
        )
      } finally {
        claudeRun = null
        set({ step: null, stoppable: false, live: null, trail: [] })
      }
      // Heard as it arrives: the held sentences that survived the second opinion are said now, in order (#448). A reply
      // that fell back says only its fallback, in afterHeard.
      const fellBack = reply.blocks.some((b) => b.kind === 'sentences' && b.quiet)
      if (get().hear === 'as-it-arrives' && !fellBack) for (const c of held) announce(c.text)
      held = []
      if (!reply.blocks.length || reply.error === 'rate-limited') set({ hushed: false })
      if (reply.error === 'rate-limited' && !again) {
        const now_ = get().conv
        if (now_) await commit({ ...now_, messages: now_.messages.filter((m) => m.id !== msg.id), updatedAt: now() })
        set({ notice: RATE_LIMITED })
        return false
      }
      // Claude went away, or its permission was taken back: set replies from here, with why when the runtime said (#517).
      const gone = reply.error === 'unavailable' || reply.reason === 'not_granted'
      if (gone) set({ mode: 'guided', modeNotice: true, modeWhy: reply.reason })
      if (!reply.blocks.length) {
        // Stopped before anything was said: nothing to keep.
        if (reply.error === 'cancelled' || reply.outcome?.end === 'cancelled') return true
        // Claude went away mid-conversation: the set replies answer, the message stays, and the notice shows (#334).
        if (gone) {
          await play(engine.answer(msg, engineCtx()))
          return true
        }
        await coachSays(card({ type: 'retry', code: reply.error ?? 'failed' }))
        return true
      }
      await coachSays(...reply.blocks)
      afterHeard()
      if (batch) {
        const { jobs } = CAPABILITIES.batchRead.run({ text: batch })
        if (jobs.length) await readJobsFrom(jobs)
      }
      return true
    }

    /** The sentences waiting for the second opinion before they are said (#448). */
    let held: Claim[] = []

    /**
     * A checked sentence as it streams (#345): shown at once. Heard as it arrives, a sentence that rests on no fact is
     * said at once; one that cites a fact, or is about the person with no marker, waits for the second opinion, which
     * may take it back (#448), and so does every sentence after it, to keep the order. A sentence quieter mode hides
     * is never said (#343).
     */
    function heard(c: Claim): void {
      set({ live: [...(get().live ?? []), c] })
      if (get().hear !== 'as-it-arrives') return
      if (get().quiet && countsThings(c.text)) return
      if (held.length || c.facts.length || c.unmarked) held.push(c)
      else announce(c.text)
    }

    /**
     * After a streamed reply is stored (#345). Heard as it arrived: the log doesn't say the message again, and a left-out
     * line is said once, as the line. Heard complete: the log says the whole message once, as it is added.
     */
    function afterHeard(): void {
      if (get().hear !== 'as-it-arrives') return set({ hushed: false })
      const last = get().conv?.messages.at(-1)
      if (!last || last.from !== 'coach') return set({ hushed: false })
      set({ silent: last.id, hushed: false })
      const block = last.blocks.find((b) => b.kind === 'sentences')
      if (block?.kind !== 'sentences') return
      // A fallback replaces what was written: it is said once, as it is (#449).
      if (block.quiet) announce(block.items.map((i) => i.text).join(' '))
      else if (block.leftOut.length) announce(leftOut(block.leftOut.length))
    }
    /** What was removed with a job, kept in memory so Undo can put it all back. */
    const removed = new Map<Id, { target: Target; source: Source | null; fits: FitRead[]; resumes: ResumeDoc[] }>()

    const readOneJob = (job: JobRequest, signal: AbortSignal) => readOne(repo, rt, job, signal)

    /**
     * Reads pasted jobs. One job gets a Job card here, then its own conversation opens and reads the fit there.
     * Several are a run of readJobs@2 (see runBatch), said first with how many reads it makes.
     */
    async function readJobsFrom(jobs: JobRequest[]): Promise<void> {
      if (jobs.length > 1) {
        const inputs = jobs.map(inputOf)
        if (inputs.every((j): j is JobInput => j !== null)) {
          await coachSays(say(batchReads(inputs.length)))
          return runBatch(() => runner.start(readJobsFlow, inputs, get().conv?.id))
        }
      }
      const job = jobs[0]
      if (!job) return
      const ctl = new AbortController()
      jobRun = ctl
      try {
        set({ step: 'url' in job ? READING_JOB_LINK : READING_POSTING, stoppable: true })
        const r = await readOneJob(job, ctl.signal)
        set({ step: null, stoppable: false })
        if ('stopped' in r) {
          await coachSays(say(READ_STOPPED))
          return
        }
        if ('text' in r) {
          // When Claude couldn't read it, offer to read it again and the way round it, tied to what was pasted.
          const about = [...(get().conv?.messages ?? [])]
            .reverse()
            .find((m) => m.from === 'person' && m.blocks.some((b) => b.kind === 'pasted'))?.id
          // A link that failed (the page, or Claude reading it) can be read again or pasted as text instead.
          const retry = r.byHand || 'url' in job
          const options: ReplyId[] = !retry
            ? ['open-jobs']
            : 'url' in job
              ? ['try-again', 'paste-instead', 'open-jobs']
              : ['try-again', 'open-jobs']
          await coachSays(say(r.text, ...(r.byHand ? [READ_FAILED_HOW] : [])), {
            kind: 'replies',
            options,
            ...(about && retry ? { about } : {})
          })
          return
        }
        await get().reloadRecords()
        if (
          !(await coachSays(
            say(r.existed ? ALREADY_HAVE : jobRead(titleOf(r.target))),
            card({ type: 'job', targetId: r.target.id })
          ))
        )
          return
        const here = get().conv?.topic
        if (here?.kind === 'job' && here.targetId === r.target.id) {
          if (!r.existed) await get().readFit(r.target.id)
        } else opts.go?.(jobChatHash(r.target.id, !r.existed))
      } finally {
        jobRun = null
        set({ step: null, stoppable: false })
      }
    }

    /** What a step reads: the link, or where the pasted text is (the newest message of the person's that pasted it). */
    function inputOf(job: JobRequest): JobInput | null {
      if ('url' in job) return { url: job.url }
      for (const m of [...(get().conv?.messages ?? [])].reverse()) {
        if (m.from !== 'person') continue
        const block = m.blocks.findIndex((b) => b.kind === 'pasted' && b.text === job.text)
        if (block >= 0) return { messageId: m.id, block }
      }
      return null
    }
    /** The job a step reads, from its input: null when the pasted message is gone. */
    function jobOf(input: JobInput): JobRequest | null {
      if ('url' in input) return { url: input.url }
      const b = get()
        .conv?.messages.find((m) => m.id === input.messageId)
        ?.blocks.at(input.block)
      return b?.kind === 'pasted' ? { text: b.text } : null
    }

    /**
     * readJobs@2: each posting is read in turn ("Reading job 2 of 4…"), each its own Job card at once, and a job that
     * can't be read says why. Then the batch's open questions are asked once, here, and the run waits on them; then
     * each fit is read. The run keeps each step's outcome, so Stop keeps what was read and a reload can continue it.
     */
    const readJobsFlow = readJobsWorkflow(repo, rt, {
      status(text, run) {
        running = run.id
        set({ step: text, stoppable: true })
      },
      async readJob(input, _run, signal) {
        const job = jobOf(input)
        if (!job) throw new StepFailed('gone')
        const r = await readOneJob(job, signal)
        if ('stopped' in r) throw new StepFailed('cancelled')
        if ('text' in r) {
          await coachSays(say(r.text))
          throw new StepFailed(r.code)
        }
        await get().reloadRecords()
        await coachSays(card({ type: 'job', targetId: r.target.id }))
        return r.target.id
      },
      async ask(qs, run) {
        if (resumed.has(run.id) || run.conversationId !== get().conv?.id) return false
        const items = qs.map((q) => ({ check: q.check, key: q.key }))
        const ids = [...new Set(qs.flatMap((q) => q.targetIds))]
        await get().reloadRecords()
        return coachSays(
          say(BATCH_ASK),
          card({ type: 'questions', targetId: ids[0], targetIds: ids, items }),
          card({ type: 'run', runId: run.id })
        )
      },
      today
    })
    /** The runs continued from their questions in this session: that step goes on without waiting again. */
    const resumed = new Set<Id>()
    /** Mock interviews (#355): the run keeps which question waits; the card keeps the words. */
    const mockFlow = mockWorkflow({
      turn(messageId, i) {
        const b = cardIn(messageId, 'mock')
        return b?.card.type === 'mock' ? b.card.turns[i] : undefined
      },
      async feedback(_run, messageId, i, signal) {
        const b = cardIn(messageId, 'mock')
        if (b?.card.type !== 'mock') return
        const t = b.card.turns[i]
        const target = b.card.targetId ? get().targets.get(b.card.targetId) : undefined
        const points = await mockPoints(t, b.card.interviewer, target, signal)
        await changeCard(messageId, (x) =>
          x.card.type === 'mock'
            ? {
                kind: 'card',
                card: {
                  ...x.card,
                  turns: x.card.turns.map((y, j) =>
                    j === i ? { ...y, feedback: points.items, ...(points.fixed ? { fixed: true as const } : {}) } : y
                  )
                }
              }
            : null
        )
      }
    })
    /**
     * Up to three points on one answer: Claude's, each checked against the facts it was given (a point about the person
     * that says more than them is dropped); or CareerOS's fixed general points when Claude can't answer or none passes.
     */
    async function mockPoints(
      t: MockTurn,
      interviewer: Interviewer,
      target: Target | undefined,
      signal: AbortSignal
    ): Promise<{ items: SentenceItem[]; fixed?: true }> {
      const fixed = { items: MOCK_FIXED.map((text) => ({ text, facts: [] })), fixed: true as const }
      const records = get().records
      const fit = target ? get().fits.get(target.id) : undefined
      const fromFit = t.requirementId
        ? (fit?.items.find((x) => x.requirementId === t.requirementId)?.recordIds ?? [])
        : []
      // No person record and no dates: the read is the same for paired personas (#355).
      const usable = records.filter((r) => r.prov.review === 'confirmed' && r.kind !== 'person' && r.kind !== 'link')
      // The achievement the question walks through comes first (#473), so a point can name it.
      const own = usable.filter((r) => r.id === t.recordId)
      const picked = [
        ...own,
        ...(fromFit.length ? usable.filter((r) => fromFit.includes(r.id)) : rankFacts(usable, t.question)).filter(
          (r) => r.id !== t.recordId
        )
      ].slice(0, 5)
      // A degree goes without its school, so no school reaches the read (the 2.1 red team, fairness).
      const given = picked.map((r) => ({
        id: r.id,
        kind: r.kind,
        text:
          r.kind === 'achievement' ? r.text : r.kind === 'education' ? r.degree || r.field || 'a degree' : labelOf(r)
      }))
      try {
        const out = await runTask(
          rt,
          mockFeedback,
          { interviewer: INTERVIEWER_CARES[interviewer], question: t.question, answer: t.answer ?? '', records: given },
          signal
        )
        const sent = new Set(given.map((g) => g.id))
        // Held to the facts it was sent and nothing else (the 2.1 red team): not the whole profile, which can stitch
        // one fact's verb to another's figure, and not the typed answer, whose typo a point would otherwise endorse.
        // A point about the person with no fact named is dropped, and so is one that calls anything verified.
        const items = out.points.flatMap((p): SentenceItem[] => {
          const facts = p.facts.filter((f) => sent.has(f))
          if (/\b(?:verified|confirmed|checked|approved|vetted)\b/i.test(p.text)) return []
          const r = checkChatSentence(`${p.text} ${facts.map((f) => `[f:${f}]`).join(' ')}`.trim(), {
            records: picked,
            sent
          })
          return r.ok && r.text && !r.unmarked ? [{ text: r.text, facts: r.facts }] : []
        })
        return items.length ? { items: items.slice(0, 3) } : fixed
      } catch (e) {
        if (signal.aborted) throw e
        return fixed
      }
    }
    const runner = createRunner(repo, [readJobsFlow as Workflow<unknown>, mockFlow as Workflow<unknown>])
    let running: Id | null = null
    runner.subscribe((run) => {
      if (run.conversationId && run.conversationId === get().conv?.id)
        set({ runs: new Map(get().runs).set(run.id, run) })
    })

    /** Runs a batch (started, or continued), then ends it with the Batch summary, as Stop does too. */
    async function runBatch(go: () => Promise<Outcome>): Promise<void> {
      let out: Outcome
      try {
        out = await go()
      } finally {
        running = null
        set({ step: null, stoppable: false })
      }
      if (out.kind === 'busy') {
        set({ notice: RUN_BUSY })
        return
      }
      if (out.kind !== 'ended') return
      const run = out.run
      const { total, tried, read } = jobsOf(run)
      await readJobs()
      const stopped = run.status === 'stopped'
      // A conversation titled for what was pasted takes the jobs' own names, company and role (#219).
      const here = get().conv
      const first = read.map((id) => get().targets.get(id)).find((t) => t !== undefined)
      if (here && first && here.titleBy === 'app' && GENERIC_TITLES.has(here.title)) {
        const title = read.length > 1 ? andMore(titleOf(first), read.length - 1) : titleOf(first)
        set({ conv: { ...here, title } })
      }
      await coachSays(
        say(stopped ? batchStopped(read.length, total) : batchDone(read.length, total)),
        card({ type: 'batch', total, tried, targetIds: read, ...(stopped ? { stopped: true } : {}) }),
        // With jobs read, "Which three should I do this week?" is the next question (#303).
        ...(read.length ? [{ kind: 'replies', options: ['shortlist'] } as Block] : [])
      )
    }

    /** A batch waiting on its questions goes on once none of them is left to answer. */
    async function continueAnswered(): Promise<void> {
      const run = [...get().runs.values()].find((r) => r.status === 'waiting' && r.workflow === READ_JOBS.id)
      if (!run) return
      const jobs = jobsOf(run)
        .read.map((id) => get().targets.get(id))
        .filter((t): t is Target => t !== undefined)
      const open = batchQuestions(jobs, usable(get().records), get().answers, get().direction, today())
      if (!open.length) await get().continueRun(run.id)
    }

    /** This conversation's runs, and a Continue card for each that stopped partway and has none yet. */
    async function readRuns(): Promise<void> {
      const conv = get().conv
      if (!conv || !get().saved) return
      try {
        const runs = (await repo.runs.all()).filter((r) => r.conversationId === conv.id)
        set({ runs: new Map(runs.map((r) => [r.id, r])) })
        const shown = new Set(
          conv.messages.flatMap((m) =>
            m.blocks.flatMap((b) => (b.kind === 'card' && b.card.type === 'run' ? [b.card.runId] : []))
          )
        )
        const paused = runs.filter(
          (r) => (r.status === 'paused' || r.status === 'waiting') && r.workflow === READ_JOBS.id && !shown.has(r.id)
        )
        const coach = speaker()
        if (paused.length) await append(...paused.map((r) => fromCoach(coach, [card({ type: 'run', runId: r.id })])))
      } catch {
        /* a run that can't be read shows no card; the jobs it read are saved */
      }
    }

    /** Finds or starts the conversation about one job, saving a new one at once with its Job card. */
    async function openJob(targetId: Id): Promise<void> {
      const found = jobConversationOf(await repo.chats.list(), targetId)
      const stored = found ? await repo.chats.get(found.id) : null
      if (stored) {
        set({ conv: stored, saved: true, missing: false })
        await readJobs()
        opts.onCreated?.(stored.id)
        return
      }
      const target = await repo.targets.get(targetId)
      if (!target) {
        set({ conv: null, saved: false, missingJob: true })
        return
      }
      const draft = newJobConversation(newId('conv'), target, opts.coach, now())
      set({ conv: draft, saved: false, missing: false })
      if (!(await roomForOne())) return
      const first = fromCoach(opts.coach, [say(JOB_HERE), card({ type: 'job', targetId })])
      const fit = await repo.latestFit(targetId)
      const records = get().records
      // A job read before, on Jobs, brings its fit read along.
      const more = fit
        ? [fromCoach(opts.coach, [card({ type: 'fit', targetId }), say(...fitSentences(fit, target, records))])]
        : []
      await commit({ ...draft, messages: [first, ...more], updatedAt: now() })
    }

    return {
      ...asyncSlice(set),
      conv: null,
      mode: 'guided',
      modeNotice: false,
      saved: false,
      missing: false,
      loadError: false,
      records: [],
      breaks: [],
      sources: new Map(),
      sourceKinds: [],
      showChecks: false,
      sendKey: 'enter',
      quiet: false,
      onBreak: false,
      hear: 'complete',
      silent: null,
      hushed: false,
      direction: null,
      targets: new Map(),
      fits: new Map(),
      answers: [],
      undoable: new Map(),
      contacts: [],
      plans: new Map(),
      paths: new Map(),
      drafts: new Map(),
      stories: new Map(),
      offers: new Map(),
      welcomeAnswer: null,
      removedContacts: new Map(),
      removedFacts: new Map(),
      removedBreaks: new Map(),
      missingJob: false,
      step: null,
      live: null,
      trail: [],
      stoppable: false,
      runs: new Map(),
      load: withLoad({
        set,
        refresh: async () => {
          const flag = opts.chat ?? chatFlag()
          const { mode, why } = await coachState(rt, flag)
          set({ mode, modeNotice: flag && mode === 'guided', modeWhy: why })
          await refresh()
          if (opts.job && !id) {
            await openJob(opts.job)
            set({ loaded: true, loadError: false })
            if (opts.fitOnOpen && get().saved) void get().readFit(opts.job)
            else if (opts.followUpOnOpen && get().saved) void get().ask('draft-follow-up')
            else if (opts.flagsOnOpen && get().saved) void get().ask('see-flags')
            else if (opts.referralOnOpen && get().saved) void get().ask('draft-referral')
            return
          }
          const stored = id ? await repo.chats.get(id) : null
          if (stored) {
            set({ conv: stored, saved: true, missing: false })
            await readJobs()
            await readRuns()
            // Getting started has one address once it is saved.
            if (opts.start) opts.onCreated?.(stored.id)
          } else if (id && !opts.start) {
            set({ conv: null, saved: false, missing: true })
          } else {
            const at = now()
            const draft: Conversation = {
              id: id ?? newId('conv'),
              title: opts.start ? GETTING_STARTED : NEW_CONVERSATION,
              titleBy: 'app',
              topic: { kind: 'topic' },
              coach: opts.start ? 'career' : opts.coach,
              createdAt: at,
              updatedAt: at,
              messages: []
            }
            set({ conv: draft, saved: false, missing: false })
            // Getting started opens on its welcome, whose replies can be picked before anything is saved.
            if (opts.start) set({ conv: { ...draft, messages: [fromCoach('career', engine.welcome(engineCtx()))] } })
          }
          set({ loaded: true, loadError: false })
          // The note is drafted to a contact the person still has, with the search note's template (#475).
          const to = opts.noteOnOpen
          if (to && !get().saved && get().contacts.some((c) => c.id === to))
            await coachSays({ kind: 'new-draft', draft: { ...searchNote(to, get().records), leftOut: [] } } as OutBlock)
        }
      }),
      async reloadRecords() {
        try {
          await readRecords()
          await readJobs()
        } catch {
          /* the chips keep what they showed */
        }
      },
      async send(blocks) {
        if (!blocks.length || get().busy || get().step) return false
        if (blocks.some((b) => b.kind === 'pasted' && bytes(b.text) > MAX_PASTE_BYTES)) {
          set({ notice: PASTE_TOO_LONG })
          return false
        }
        const msg = fromPerson(blocks)
        if (!(await append(msg))) return false
        const turn = engine.answer(msg, engineCtx())
        // Distress, with chat on: the fixed acknowledgement, then a short Claude reply under the wellbeing rules
        // (#342). A crisis is never sent to Claude: the engine answers it alone.
        if (get().mode === 'chat' && wellbeingOf(wordsOf(msg)) === 'distress') {
          await comfortWithClaude(msg, turn)
          return true
        }
        // With chat on, Claude decides what the person's own words ask for, through its tools (PRD v2.5 section 5.1,
        // #515). Code still answers a crisis, sorts anything pasted (nothing is read until the person picks), and reads
        // the job the person was just asked for. Set replies answer only where chat can't run.
        if (get().mode !== 'chat' || wellbeingOf(wordsOf(msg)) === 'crisis' || hasPaste(msg) || turn.kind === 'job') {
          await play(turn)
          return true
        }
        return answerWithClaude(msg)
      },
      async setQuiet(on) {
        if (await runSave(ctx, () => repo.setPrefs({ quiet: on }))) set({ quiet: on })
      },
      async setBreak(until) {
        const day = localDay(today())
        const next = until ? { breakUntil: until } : { breakUntil: undefined, backFrom: day }
        if (await runSave(ctx, () => repo.setPrefs(next))) set({ onBreak: !!until })
      },
      async retry(messageId) {
        const conv = get().conv
        if (!conv || get().busy || get().step) return
        const at = conv.messages.findIndex((m) => m.id === messageId)
        const person = conv.messages
          .slice(0, at)
          .reverse()
          .find((m) => m.from === 'person')
        if (at < 0 || !person) return
        // The failed reply's card goes; the new answer takes its place.
        if (!(await commit({ ...conv, messages: conv.messages.filter((m) => m.id !== messageId), updatedAt: now() })))
          return
        await answerWithClaude(person, true)
      },
      async ask(id) {
        if (get().busy || get().step) return
        if (!(await append(fromPerson([{ kind: 'words', text: REPLY_WORDS[id] }])))) return
        await play(engine.pick(id, undefined, engineCtx()))
      },
      async pick(messageId, reply) {
        const conv = get().conv
        if (!conv || get().busy || get().step) return
        const msg = conv.messages.find((m) => m.id === messageId)
        const block = msg?.blocks.find((b) => b.kind === 'replies')
        if (!msg || block?.kind !== 'replies' || block.picked || !block.options.includes(reply)) return
        if (!get().saved && !(await roomForOne())) return
        const locked: Conversation = {
          ...conv,
          messages: conv.messages.map((m) =>
            m.id !== messageId
              ? m
              : { ...m, blocks: m.blocks.map((b) => (b.kind === 'replies' ? { ...b, picked: reply } : b)) }
          ),
          updatedAt: now()
        }
        if (!(await commit(locked))) return
        const about = block.about ? conv.messages.find((m) => m.id === block.about) : undefined
        await play(engine.pick(reply, about, engineCtx()))
      },
      async pickNext(messageId, step) {
        const conv = get().conv
        if (!conv || get().busy || get().step || conv.messages.at(-1)?.id !== messageId) return null
        const block = conv.messages.at(-1)?.blocks.find((b) => b.kind === 'next')
        const chosen = block?.kind === 'next' && block.picked === undefined ? block.steps[step] : undefined
        if (!chosen) return null
        const locked: Conversation = {
          ...conv,
          messages: conv.messages.map((m) =>
            m.id !== messageId
              ? m
              : { ...m, blocks: m.blocks.map((b) => (b.kind === 'next' ? { ...b, picked: step } : b)) }
          ),
          updatedAt: now()
        }
        return (await commit(locked)) ? chosen : null
      },
      async handOff(prompt) {
        if (get().busy || get().step) return
        await coachSays(card({ type: 'claude-chat', prompt }))
      },
      async attach(file) {
        if (get().busy || get().step) return
        if (!(await append(fromPerson([{ kind: 'file', name: file.name, size: file.size }])))) return
        await finishRead(await runRead({ kind: 'file', file }))
      },
      async switchCoach(coach) {
        const { conv, saved } = get()
        if (!conv || conv.coach === coach || get().busy || get().step) return
        if (!saved) {
          set({ conv: { ...conv, coach } })
          return
        }
        // A saved conversation moves to another coach only by a hand-over (#352): code writes the brief it gets.
        const joined = engine
          .joined(coach, { ...engineCtx(), coach })
          .map((b) => (b.kind === 'divider' ? { ...b, brief: briefOf(conv) } : b))
        await commit({ ...conv, coach, messages: [...conv.messages, fromCoach(coach, joined)], updatedAt: now() })
      },
      async rename(title) {
        const conv = get().conv
        const t = title.replace(/\s+/g, ' ').trim().slice(0, 120)
        if (!conv || !t) return false
        if (!get().saved) {
          set({ conv: { ...conv, title: t, titleBy: 'person' } })
          return true
        }
        return commit({ ...conv, title: t, titleBy: 'person', updatedAt: now() })
      },
      async setShowChecks(on) {
        set({ showChecks: on })
        await runSave(ctx, () => repo.setPrefs({ showChecks: on }))
      },
      confirmFacts: (ids) =>
        review(() =>
          eachLogged(
            repo,
            ids,
            (fid) => repo.setReview(fid, 'confirmed'),
            (fid) => factDone('fact-confirmed', fid)
          )
        ),
      rejectFact: (fid) =>
        review(async () => {
          await repo.setReview(fid, 'rejected')
          await logActivity(repo, factDone('fact-rejected', fid))
        }),
      bringBack: (ids) =>
        review(() =>
          eachLogged(
            repo,
            ids,
            (fid) => repo.setReview(fid, 'unreviewed'),
            (fid) => ({ kind: 'undo', ref: { collection: 'records', id: fid }, to: 'unreviewed' })
          )
        ),
      setPlanItem: (messageId, item, done) => tickAndLog(docIn(messageId, 'first-week'), 'first-week', item, done),
      dismissWellbeing: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'wellbeing' ? { kind: 'card', card: { type: 'wellbeing', dismissed: true } } : null
        ),
      // Saved over the direction this screen shows (its rev); the save reads it again, with its new rev.
      saveDirection: (d) => runSave(ctx, () => repo.setDirection({ ...d, rev: get().direction?.rev })),
      async readFit(targetId) {
        if (get().busy || get().step) return
        set({ step: CHECKING, stoppable: false })
        try {
          await refresh()
          const target = get().targets.get(targetId)
          if (!target) return void (await coachSays(say(JOB_GONE)))
          if (!target.requirements.length) return void (await coachSays(say(NO_REQUIREMENTS_HERE)))
          const records = usable(get().records)
          if (!records.length)
            return void (await coachSays(say(NO_PROFILE), { kind: 'replies', options: ['add-resume'] }))
          // Deal-breakers first, by code: a failed one is a Skip whatever the skills, an unknown one is asked.
          const { failed, unknown } = jobVerdict(target, null, records, get().answers, get().direction, today())
          if (failed) {
            // The job on Jobs says the same: Skip, from this deal-breaker.
            await runSave(ctx, () => settleTarget(repo, targetId))
            return void (await coachSays(card({ type: 'fit', targetId }), say(stoppedAt(failedWhat(failed)))))
          }
          // Every unknown deal-breaker is asked together, once, sponsorship first (PRD 9.9).
          if (unknown) {
            const open = openQuestions(jobVerdict(target, null, records, get().answers, get().direction, today()))
            const items = [...open.filter((d) => d.check === 'sponsor'), ...open.filter((d) => d.check !== 'sponsor')]
            return void (await coachSays(
              say(BEFORE_FIT),
              card({ type: 'questions', targetId, items: items.map((d) => ({ check: d.check, key: d.key })) })
            ))
          }
          set({ step: checkingThen(target.requirements.filter((r) => r.tier !== 'boilerplate').length) })
          let fit: FitRead | undefined
          try {
            fit = await runFit(repo, rt, targetId)
          } catch (e) {
            const text =
              e instanceof FitError
                ? e.message
                : e instanceof AiError
                  ? (aiNotice(e.code) ?? READ_STOPPED)
                  : SAVE_FAILED
            return void (await coachSays(say(text)))
          }
          if (!fit) return void (await coachSays(say(JOB_GONE)))
          await readJobs()
          const latest = get().fits.get(targetId) ?? fit
          const blocks = [card({ type: 'fit', targetId }), say(...fitSentences(latest, target, get().records))]
          // Another must-have the profile can't show (a licence, a clearance): asked here, and the read follows the answer.
          const asks = (latest.asks ?? [])
            .map((id) => target.requirements.find((r) => r.id === id))
            .filter((r) => r !== undefined)
          if (asks.length)
            blocks.push(
              say(asks.length > 1 ? MORE_MUSTS : ONE_MORE),
              card({
                type: 'questions',
                targetId,
                items: asks.map((r) => ({ check: 'must', key: answerKey(r) }))
              })
            )
          await coachSays(...blocks)
        } finally {
          set({ step: null, stoppable: false })
        }
      },
      async answer(messageId, targetId, check, key, ans) {
        const target = get().targets.get(targetId)
        if (!target || get().busy || get().step) return
        let asked: { asked: string; kind: EligibilityAnswer['kind'] } | undefined
        if (check === 'must') {
          const req = target.requirements.find((r) => answerKey(r) === key)
          if (req) asked = { asked: req.text, kind: gateKind(req.text) }
        } else {
          const d = jobVerdict(target, null, get().records, get().answers, get().direction, today()).dealBreakers.find(
            (x) => x.key === key
          )
          if (d) asked = { asked: d.asked, kind: d.kind }
        }
        if (!asked) return
        const a = asked
        if (!(await runSave(ctx, () => keepAnswer(repo, { key, ...a, answer: ans }, targetId)))) return
        // Deal-breakers asked before the fit read: once the last one is answered, the read goes on.
        const conv = get().conv
        const msg = conv?.messages.find((m) => m.id === messageId)
        // A batch's questions (several jobs): the last answer lets the waiting batch go on to read the fits.
        const batch = msg?.blocks.some((b) => b.kind === 'card' && b.card.type === 'questions' && b.card.targetIds)
        if (batch) return continueAnswered()
        if (check === 'must' || conv?.messages[conv.messages.length - 1]?.id !== messageId) return
        await refresh()
        const now = jobVerdict(target, null, usable(get().records), get().answers, get().direction, today())
        if (!now.unknown) await get().readFit(targetId)
      },
      async gapAnswer(targetId, requirementId, ans, roles) {
        if (get().busy || get().step) return
        const req = get()
          .targets.get(targetId)
          ?.requirements.find((r) => r.id === requirementId)
        if (!req) return
        const kind = isDegreeAsk(req) ? 'degree' : 'years'
        await runSave(ctx, () =>
          keepAnswer(repo, {
            key: softKey(kind, req, targetId),
            kind,
            asked: req.text,
            answer: ans,
            ...(kind === 'years' ? { roles: roles ?? [] } : {})
          })
        )
      },
      async keepWorkAnswer(check, ans) {
        if (get().busy || get().step) return
        const asked =
          check === 'work'
            ? { key: WORK_KEY, kind: 'work-authorization' as const, asked: WORK_ASKED }
            : { key: SPONSOR_KEY, kind: 'sponsorship' as const, asked: SPONSOR_ASKED }
        await runSave(ctx, () => keepAnswer(repo, { ...asked, answer: ans }))
      },
      async removeJob(targetId) {
        const target = get().targets.get(targetId)
        if (!target) return
        const snap = {
          target,
          source: await repo.sources.get(target.sourceId),
          fits: (await repo.fitReads.all()).filter((f) => f.targetId === targetId),
          resumes: (await repo.resumes.all()).filter((r) => r.targetId === targetId)
        }
        if (await runSave(ctx, () => removeTarget(repo, targetId))) {
          removed.set(targetId, snap)
          set({ undoable: new Map([...get().undoable, [targetId, titleOf(target)]]) })
        }
      },
      async undoRemove(targetId) {
        const snap = removed.get(targetId)
        if (!snap) return
        const ok = await runSave(ctx, async () => {
          if (snap.source) await repo.sources.put(snap.source)
          for (const f of snap.fits) await repo.fitReads.put(f)
          for (const r of snap.resumes) await repo.resumes.put(r)
          await repo.targets.put(snap.target)
          await logActivity(repo, { kind: 'undo', ref: { collection: 'targets', id: targetId } })
        })
        if (ok) {
          removed.delete(targetId)
          const rest = new Map(get().undoable)
          rest.delete(targetId)
          set({ undoable: rest })
        }
      },
      async handover(messageId, choice) {
        if (get().busy || get().step) return
        let open = false
        await changeCard(messageId, (b) => {
          if (b.card.type !== 'handover' || b.card.choice) return null
          open = true
          return { kind: 'card', card: { ...b.card, choice } }
        })
        if (!open) return
        // Switch moves the conversation to the card's coach, with code's brief (#352); Stay answers from this one.
        const card = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'handover')
        const to = card?.kind === 'card' && card.card.type === 'handover' ? card.card.to : null
        if (choice === 'switch' && to) return get().switchCoach(to)
        await refresh()
        await play(engine.handover(choice, engineCtx(), to ?? undefined))
      },
      async gapAction(action, key) {
        if (get().busy || get().step) return
        await refresh()
        const { targets, fits, records, answers } = get()
        const gap = gapsAcross([...targets.values()], fits, records, answers).gaps.find((g) => g.key === key)
        if (!gap || (action === 'describe' && !gap.relatedId)) return
        const words = forGap(action === 'describe' ? DESCRIBE_IT : MAKE_PLAN, gap.text).slice(0, 400)
        if (!(await append(fromPerson([{ kind: 'words', text: words }])))) return
        if (action === 'describe' && gap.relatedId)
          await coachSays(
            say(BRIDGE_INTRO, BRIDGE_YOURS),
            card({ type: 'bridge', recordId: gap.relatedId, gap: gap.text })
          )
        else
          await coachSays(
            { kind: 'new-plan', plan: { kind: 'learning', gap: gap.text, targetIds: gap.targetIds, done: [] } },
            say(NO_COURSES, HANDS_ON)
          )
      },
      async saveBridge(messageId, text) {
        const block = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'bridge')
        if (block?.kind !== 'card' || block.card.type !== 'bridge' || block.card.savedId) return null
        const recordId = block.card.recordId
        const before = new Set((await repo.records.all()).map((r) => r.id))
        // The profile's own path: its checks (honesty/bridge.ts), its "your words" record and its errors.
        const why = await createProfileStore(repo, rt, { quiet: true }).getState().bridge(recordId, text)
        if (why) return why
        const saved = (await repo.records.all()).find(
          (r) => r.kind === 'achievement' && r.bridgeOf === recordId && !before.has(r.id)
        )
        await get().reloadRecords()
        if (!saved) return null
        await changeCard(messageId, (b) =>
          b.card.type === 'bridge' ? { kind: 'card', card: { ...b.card, savedId: saved.id } } : null
        )
        await coachSays(say({ text: SAVED_YOURS, facts: [saved.id] }))
        return null
      },
      async aimFor(messageId, title) {
        const d = CAPABILITIES.setDirection.run({ wants: title, had: get().direction })
        if (!d) return false
        const t = d.wants
        const ok = await get().saveDirection(d)
        if (ok)
          await changeCard(messageId, (b) =>
            b.card.type === 'roles' ? { kind: 'card', card: { type: 'roles', picked: t } } : null
          )
        return ok
      },
      dismissRoles: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'roles' && !b.card.picked ? { kind: 'card', card: { type: 'roles', dismissed: true } } : null
        ),
      dismissBridge: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'bridge' && !b.card.savedId ? { kind: 'card', card: { ...b.card, dismissed: true } } : null
        ),
      async bridgeRole(messageId, recordId) {
        if (get().busy || get().step) return
        const offer = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'bridge-offer')
        if (offer?.kind !== 'card' || offer.card.type !== 'bridge-offer' || offer.card.dismissed) return
        await refresh()
        const role = offerRoles(get().records, offer.card.sourceId).find((r) => r.id === recordId)
        if (!role) return
        // A Your words card for this role still open in the conversation is the one to write in; no second one.
        const open = get().conv?.messages.some((m) =>
          m.blocks.some(
            (b) =>
              b.kind === 'card' &&
              b.card.type === 'bridge' &&
              b.card.recordId === recordId &&
              !b.card.savedId &&
              !b.card.dismissed
          )
        )
        if (open) return
        const words = sayRoleIn(labelOf(role), fieldOf(get().direction?.wants)).slice(0, 400)
        if (!(await append(fromPerson([{ kind: 'words', text: words }])))) return
        await coachSays(say(BRIDGE_INTRO, BRIDGE_YOURS), card({ type: 'bridge', recordId }))
      },
      dismissBridgeOffer: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'bridge-offer' ? { kind: 'card', card: { ...b.card, dismissed: true } } : null
        ),
      setPlanStep: (messageId, step, done) => tickAndLog(docIn(messageId, 'plan'), 'learning', String(step), done),
      async setPathStep(pathId, stepId, done) {
        if (!(await savePath(pathId, (p) => tickStep(p, stepId, done, now())))) return
        await logActivity(repo, {
          kind: done ? 'plan-step-done' : 'plan-step-undone',
          ref: { collection: 'learningPaths', id: pathId, part: stepId }
        })
      },
      removePlan: (messageId, removed) =>
        changePlan(docIn(messageId, 'plan'), (p) => {
          const { removed: _was, ...rest } = p
          void _was
          return removed ? { ...rest, removed: true } : rest
        }),
      async addContact(messageId, fields) {
        const block = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'contact')
        if (block?.kind !== 'card' || block.card.type !== 'contact' || block.card.contactId || get().busy) return null
        const f = cleanContact(fields)
        if (!f) return CONTACT_NEEDS
        if ((await repo.contacts.all()).length >= MAX_CONTACTS) return TOO_MANY_CONTACTS
        const at = now()
        // The sentence it came from stays in the conversation, not on the contact; the private note goes only here.
        const contact: Contact = { id: newId('contact'), ...f, addedAt: at, updatedAt: at }
        // The save reads the contacts again, this one with its rev.
        if (!(await runSave(ctx, () => repo.contacts.put(contact)))) return null
        // Once saved, the card keeps only the contact's id and draws the rest live, so removing the contact leaves no
        // copy of them in the conversation or its backups (#428). The person's own message still holds what they typed.
        await changeCard(messageId, (b) =>
          b.card.type === 'contact'
            ? { kind: 'card', card: { type: 'contact', quote: '', name: '', company: '', contactId: contact.id } }
            : null
        )
        // In the job's own conversation, a contact at its company is the first way in: the referral ask follows.
        const topic = get().conv?.topic
        const t = topic?.kind === 'job' ? get().targets.get(topic.targetId) : undefined
        const next =
          t && sameCompany(t.company, contact.company, spellingsOf(get().records))
            ? engine.pick('draft-referral', undefined, engineCtx())
            : null
        await coachSays(say(contactSaved(contact.name)), ...(next?.kind === 'say' ? next.blocks : []))
        return null
      },
      async updateContact(cid, fields) {
        const had = get().contacts.find((c) => c.id === cid)
        if (!had) return null
        const f = cleanContact(fields)
        if (!f) return CONTACT_NEEDS
        // Role, how-you-know-them and the private note are the person's to clear: what they left empty is dropped.
        const { role: _r, how: _h, note: _n, quote: _q, ...rest } = had
        void [_r, _h, _n, _q]
        const next: Contact = { ...rest, ...f, updatedAt: now() }
        await runSave(ctx, () => repo.contacts.put(next))
        return null
      },
      async removeContact(cid) {
        const had = get().contacts.find((c) => c.id === cid)
        if (!had) return
        // Its log lines and its place on events go with it, and come back with Undo (model/network.ts).
        let gone = null as RemovedContact | null
        const ok = await runSave(ctx, async () => {
          gone = await removeContactAndLog(repo, cid)
        })
        if (!ok) return
        if (gone) removedWith.set(cid, gone)
        set({
          contacts: get().contacts.filter((c) => c.id !== cid),
          removedContacts: new Map([...get().removedContacts, [cid, had]])
        })
      },
      async undoRemoveContact(cid) {
        const had = get().removedContacts.get(cid)
        if (!had) return
        const gone = removedWith.get(cid)
        if (!(await runSave(ctx, () => (gone ? putBackContact(repo, gone) : repo.contacts.put(had))))) return
        removedWith.delete(cid)
        const rest = new Map(get().removedContacts)
        rest.delete(cid)
        set({ removedContacts: rest })
      },
      async addCredential(messageId, values) {
        const block = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'credential')
        if (block?.kind !== 'card' || block.card.type !== 'credential' || block.card.recordId || get().busy) return null
        const cred = CAPABILITIES.proposeCredential.run({ values })
        if (!cred) return CREDENTIAL_NEEDS_NAME
        const name = cred.name
        const id = await createProfileStore(repo, rt).getState().addCredential(cred)
        await get().reloadRecords()
        if (!id) return SAVE_FAILED
        await changeCard(messageId, (b) =>
          b.card.type === 'credential' ? { kind: 'card', card: { type: 'credential', recordId: id } } : null
        )
        await coachSays(say(credentialSaved(name)))
        return null
      },
      dismissCredential: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'credential' && !b.card.recordId
            ? { kind: 'card', card: { type: 'credential', dismissed: true } }
            : null
        ),
      async removeCredential(rid) {
        const had = get().records.find((r) => r.id === rid)
        if (!had || had.prov.review === 'rejected') return
        const ok = await createProfileStore(repo, rt).getState().reject(rid)
        if (ok) set({ removedFacts: new Map([...get().removedFacts, [rid, had.prov.review]]) })
        await get().reloadRecords()
      },
      async offerAliases(recordId) {
        if (get().busy || get().step) return
        await refresh()
        const rec = get().records.find((r) => r.id === recordId)
        if (!rec || rec.prov.review === 'rejected' || !OFFERS_ALIASES.includes(rec.kind) || !hasAliases(rec)) return
        const open = get().conv?.messages.some((m) =>
          m.blocks.some((b) => b.kind === 'card' && b.card.type === 'aliases' && b.card.recordId === recordId)
        )
        if (open) return
        const words = otherSpellingsLabel(nameOf(rec)).slice(0, 400)
        if (!(await append(fromPerson([{ kind: 'words', text: words }])))) return
        await coachSays(say(ALIASES_HOW), card({ type: 'aliases', recordId }))
      },
      async setAliases(recordId, aliases) {
        const why = await createProfileStore(repo, rt).getState().setAliases(recordId, aliases)
        await get().reloadRecords()
        return why
      },
      async undoRemoveCredential(rid) {
        const review = get().removedFacts.get(rid)
        if (!review) return
        const ok = await createProfileStore(repo, rt)
          .getState()
          .restore([{ id: rid, review }])
        if (ok) {
          const rest = new Map(get().removedFacts)
          rest.delete(rid)
          set({ removedFacts: rest })
        }
        await get().reloadRecords()
      },
      async addBreak(messageId, f) {
        const block = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'career-break')
        if (block?.kind !== 'card' || block.card.type !== 'career-break' || block.card.breakId || get().busy)
          return null
        const checked = CAPABILITIES.proposeCareerBreak.run(f)
        if (!checked.ok) return checked.bad === 'start' ? BREAK_START_BAD : BREAK_END_BAD
        const b: CareerBreak = { id: newId('brk'), ...checked.fields, addedAt: now(), updatedAt: now() }
        if (!(await runSave(ctx, () => repo.careerBreaks.put(b)))) return SAVE_FAILED
        await changeCard(messageId, (x) =>
          x.card.type === 'career-break' ? { kind: 'card', card: { type: 'career-break', breakId: b.id } } : null
        )
        await coachSays(say(BREAK_SAVED))
        return null
      },
      async saveStory(messageId) {
        const block = cardIn(messageId, 'story')
        if (!block || block.card.type !== 'story' || !block.card.draft || block.card.storyId || get().busy) return null
        // The facts may have changed since the card was made: the parts are checked again before it is saved.
        if (checkStory(block.card.draft, get().records)) return STORY_CHANGED
        const at = now()
        const story: Story = { id: newId('story'), ...block.card.draft, createdAt: at, updatedAt: at }
        if (!(await runSave(ctx, () => repo.stories.put(story)))) return SAVE_FAILED
        set({ stories: new Map(get().stories).set(story.id, { ...story, rev: 1 }) })
        await changeCard(messageId, () => ({ kind: 'card', card: { type: 'story', storyId: story.id } }))
        announce(STORY_SAVED)
        return null
      },
      async editStory(storyId, parts) {
        const had = get().stories.get(storyId)
        if (!had) return null
        // A part the person wrote in place of a blank is theirs, with no tags; any part on facts is held to them.
        const next: Story = {
          ...had,
          parts,
          recordIds: [...new Set(Object.values(parts).flatMap((p) => p.facts))],
          updatedAt: now()
        }
        const bad = checkStory(next, get().records)
        if (bad) return storyPartFails(bad.part)
        if (!(await runSave(ctx, () => repo.stories.put(next)))) return SAVE_FAILED
        set({ stories: new Map(get().stories).set(storyId, { ...next, rev: (had.rev ?? 0) + 1 }) })
        return null
      },
      async removeStory(messageId) {
        const block = cardIn(messageId, 'story')
        if (!block || block.card.type !== 'story' || !block.card.storyId) return
        const story = get().stories.get(block.card.storyId)
        if (!story) return
        removedStories.set(messageId, story)
        await repo.stories.remove(story.id)
        const rest = new Map(get().stories)
        rest.delete(story.id)
        set({ stories: rest })
        await changeCard(messageId, (b) =>
          b.card.type === 'story' ? { kind: 'card', card: { ...b.card, removed: true } } : null
        )
      },
      async undoRemoveStory(messageId) {
        const story = removedStories.get(messageId)
        if (!story) return
        const { rev: _rev, ...doc } = story
        void _rev
        if (!(await runSave(ctx, () => repo.stories.put(doc)))) return
        removedStories.delete(messageId)
        set({ stories: new Map(get().stories).set(story.id, { ...doc, rev: 1 }) })
        await changeCard(messageId, () => ({ kind: 'card', card: { type: 'story', storyId: story.id } }))
      },
      async answerMock(messageId, turn, text) {
        const words = text.replace(/\r/g, '').trim().slice(0, 4000)
        const b = cardIn(messageId, 'mock')
        if (!words || b?.card.type !== 'mock' || b.card.ended || get().busy || get().step) return
        await changeCard(messageId, (x) =>
          x.card.type === 'mock'
            ? {
                kind: 'card',
                card: { ...x.card, turns: x.card.turns.map((y, j) => (j === turn ? { ...y, answer: words } : y)) }
              }
            : null
        )
        set({ step: MOCK_WAITING, busy: true })
        try {
          const runId = b.card.runId
          const out = runId
            ? await runner.continue(runId)
            : await runner.start(mockFlow, { messageId, count: b.card.turns.length }, get().conv?.id)
          const run = 'run' in out ? out.run : null
          if (!run) return
          const done = run.status === 'done'
          await changeCard(messageId, (x) =>
            x.card.type === 'mock'
              ? { kind: 'card', card: { ...x.card, runId: run.id, ...(done ? { ended: 'done' as const } : {}) } }
              : null
          )
          announce(done ? MOCK_DONE : MOCK_FEEDBACK)
        } finally {
          set({ step: null, busy: false })
        }
      },
      async prepStory(targetId, requirementId) {
        const t = get().targets.get(targetId)
        const req = t?.requirements.find((q) => q.id === requirementId)
        if (!t || !req || get().busy) return
        const draft = buildStory(req.text, get().records, { targetIds: [t.id] })
        await coachSays(...(draft ? [say(STORY_INTRO), card({ type: 'story', draft })] : [say(NO_STORY_FACT)]))
      },
      async prepPractise(targetId, interviewer) {
        const t = get().targets.get(targetId)
        if (!t || get().busy) return
        await coachSays(
          card({ type: 'mock', interviewer, targetId: t.id, turns: mockQuestions(t, get().records, interviewer) })
        )
      },
      async saveOffer(messageId, fields) {
        const b = cardIn(messageId, 'offer-form')
        if (b?.card.type !== 'offer-form' || b.card.saved || get().busy) return null
        const problem = offerProblem(fields)
        if (problem) return OFFER_PROBLEMS[problem]
        const at = now()
        const had = b.card.offerId ? get().offers.get(b.card.offerId) : undefined
        const offer: Offer = {
          id: had?.id ?? newId('offer'),
          company: fields.company.trim(),
          role: fields.role.trim(),
          ...(fields.level?.trim() ? { level: fields.level.trim() } : {}),
          ...(fields.targetId && get().targets.has(fields.targetId) ? { targetId: fields.targetId } : {}),
          items: fields.items,
          ...(fields.refreshers?.trim() ? { refreshers: fields.refreshers.trim() } : {}),
          ...Object.fromEntries(OFFER_TERMS.flatMap((t) => (fields[t]?.trim() ? [[t, fields[t].trim()]] : []))),
          createdAt: had?.createdAt ?? at,
          updatedAt: at,
          ...(had?.rev ? { rev: had.rev } : {})
        }
        let rev = 0
        if (!(await runSave(ctx, async () => (rev = await repo.offers.put(offer))))) return SAVE_FAILED
        set({ offers: new Map(get().offers).set(offer.id, { ...offer, rev }) })
        await changeCard(messageId, (x) =>
          x.card.type === 'offer-form' ? { kind: 'card', card: { ...x.card, saved: offer.id } } : null
        )
        const shown = get().conv?.messages.some((m) =>
          m.blocks.some((x) => x.kind === 'card' && x.card.type === 'offers')
        )
        if (!shown) await coachSays(card({ type: 'offers' }))
        announce(OFFER_SAVED)
        return null
      },
      async dismissOffer(messageId) {
        await changeCard(messageId, (x) =>
          x.card.type === 'offer-form' && !x.card.saved ? { kind: 'card', card: { ...x.card, dismissed: true } } : null
        )
      },
      async offerForm(offerId) {
        if (get().busy) return
        await coachSays(card({ type: 'offer-form', ...(offerId ? { offerId } : {}) }))
      },
      async removeOffer(offerId) {
        const o = get().offers.get(offerId)
        if (!o || get().busy) return
        removedOffers.set(offerId, o)
        if (!(await runSave(ctx, () => repo.offers.remove(offerId)))) return
        const rest = new Map(get().offers)
        rest.delete(offerId)
        set({ offers: rest })
        announce(OFFER_REMOVED(o.company))
      },
      async undoRemoveOffer(offerId) {
        const o = removedOffers.get(offerId)
        if (!o) return
        const { rev: _rev, ...doc } = o
        void _rev
        if (!(await runSave(ctx, () => repo.offers.put(doc)))) return
        removedOffers.delete(offerId)
        set({ offers: new Map(get().offers).set(offerId, { ...doc, rev: 1 }) })
      },
      async saveFirst90(messageId) {
        const b = cardIn(messageId, 'first-90')
        if (b?.card.type !== 'first-90' || b.card.planId || get().busy) return
        const t = get().targets.get(b.card.targetId)
        // Only for a job the person accepted (#361).
        if (t?.status !== 'Accepted') return
        const at = now()
        const plan: Plan = {
          id: newId('plan'),
          kind: 'first-90',
          targetIds: [t.id],
          done: [],
          ...(b.card.wording ? { wording: b.card.wording } : {}),
          madeIn: { id: get().conv!.id, title: get().conv!.title },
          createdAt: at,
          updatedAt: at
        }
        let rev = 0
        if (!(await runSave(ctx, async () => (rev = await repo.plans.put(plan))))) return
        set({ plans: new Map(get().plans).set(plan.id, { ...plan, rev }) })
        await changeCard(messageId, (x) =>
          x.card.type === 'first-90' ? { kind: 'card', card: { ...x.card, planId: plan.id } } : null
        )
      },
      setFirst90Step: async (messageId, step, done) => {
        const b = cardIn(messageId, 'first-90')
        if (b?.card.type !== 'first-90' || !b.card.planId) return
        await tickAndLog(b.card.planId, 'first-90', step, done)
      },
      async outreachMark(messageId, step, as, checkBackOn) {
        const b = cardIn(messageId, 'outreach')
        if (b?.card.type !== 'outreach' || get().busy) return
        const at = now()
        const had = b.card.planId ? get().plans.get(b.card.planId) : undefined
        const base: Plan =
          had?.kind === 'outreach'
            ? had
            : {
                id: newId('plan'),
                kind: 'outreach',
                targetIds: b.card.targetIds,
                done: [],
                passed: [],
                madeIn: { id: get().conv!.id, title: get().conv!.title },
                createdAt: at,
                updatedAt: at
              }
        if (base.kind !== 'outreach') return
        if (step.way === 'person') {
          // A step that starts from a person (#475): Done keeps the contact as done, Not this one as passed on.
          if (!step.contactId) return
          const mark: Plan =
            as === 'done'
              ? { ...base, done: [...new Set([...base.done, step.contactId])], updatedAt: at }
              : { ...base, passed: [...new Set([...base.passed, `${step.contactId}:person`])], updatedAt: at }
          let markRev = 0
          if (!(await runSave(ctx, async () => void (markRev = await repo.plans.put(mark))))) return
          set({ plans: new Map(get().plans).set(mark.id, { ...mark, rev: markRev }) })
          if (!b.card.planId)
            await changeCard(messageId, (x) =>
              x.card.type === 'outreach' ? { kind: 'card', card: { ...x.card, planId: mark.id } } : null
            )
          return
        }
        if (!step.targetId) return
        const key = `${step.targetId}:${step.way}`
        // Done on an ask moves the job on to applying, since a referral or a conversation still needs an application
        // (the 2.1 panel); Done on applying finishes the job. Not this one passes on that way in only.
        const asks = ['referral', 'network', 'informational'].map((w) => `${step.targetId}:${w}`)
        const next: Plan =
          as === 'done' && step.way === 'apply'
            ? { ...base, done: [...new Set([...base.done, step.targetId])], updatedAt: at }
            : as === 'done'
              ? { ...base, passed: [...new Set([...base.passed, ...asks])], updatedAt: at }
              : { ...base, passed: [...new Set([...base.passed, key])], updatedAt: at }
        // A day to check back, picked on Done for an ask: the job's date and a next step the person set (#474).
        const t = get().targets.get(step.targetId)
        const way = step.way === 'referral' || step.way === 'network' || step.way === 'informational' ? step.way : null
        const name = step.contactId ? get().contacts.find((c) => c.id === step.contactId)?.name : undefined
        const job: Target | null =
          as === 'done' && way && t && checkBackOn && /^\d{4}-\d{2}-\d{2}$/.test(checkBackOn)
            ? {
                ...t,
                dueOn: checkBackOn,
                nextStep: checkBackStep(way, t.company, t.role, checkBackOn, name),
                nextStepBy: 'person'
              }
            : null
        let rev = 0
        let jobRev = 0
        const ok = await runSave(ctx, async () => {
          if (job) jobRev = await repo.targets.put(job)
          rev = await repo.plans.put(next)
        })
        if (!ok) return
        if (job) set({ targets: new Map(get().targets).set(job.id, { ...job, rev: jobRev }) })
        set({ plans: new Map(get().plans).set(next.id, { ...next, rev }) })
        if (!b.card.planId)
          await changeCard(messageId, (x) =>
            x.card.type === 'outreach' ? { kind: 'card', card: { ...x.card, planId: next.id } } : null
          )
      },
      async outreachDraft(_messageId, step) {
        if (step.way === 'person') {
          // A note about the search to a contact (#475): about no one job; the name is put in by the card.
          if (!step.contactId || get().busy || !get().contacts.some((c) => c.id === step.contactId)) return
          const draft = { ...searchNote(step.contactId, get().records), leftOut: [] }
          await coachSays({ kind: 'new-draft', draft } as OutBlock)
          return
        }
        const t = step.targetId ? get().targets.get(step.targetId) : undefined
        if (!t || get().busy || step.way === 'apply') return
        const kind = step.way === 'referral' ? 'referral' : step.way === 'network' ? 'who' : 'informational'
        const draft = {
          ...CAPABILITIES.draftMessage.run({
            kind,
            targetId: t.id,
            ...(step.contactId ? { contactId: step.contactId } : {}),
            records: get().records
          }),
          leftOut: []
        }
        await coachSays({ kind: 'new-draft', draft } as OutBlock)
      },
      async stopMock(messageId) {
        const b = cardIn(messageId, 'mock')
        if (b?.card.type !== 'mock' || b.card.ended) return
        if (b.card.runId) await runner.leave(b.card.runId)
        await changeCard(messageId, (x) =>
          x.card.type === 'mock' ? { kind: 'card', card: { ...x.card, ended: 'stopped' } } : null
        )
        announce(MOCK_STOPPED)
      },
      async updateBreak(bid, f) {
        const had = get().breaks.find((b) => b.id === bid)
        if (!had) return null
        const checked = CAPABILITIES.proposeCareerBreak.run(f)
        if (!checked.ok) return checked.bad === 'start' ? BREAK_START_BAD : BREAK_END_BAD
        // What the person cleared (the end, the note) is dropped, not kept from before.
        const { end: _e, reason: _r, ...rest } = had
        void [_e, _r]
        const next: CareerBreak = { ...rest, ...checked.fields, updatedAt: now() }
        return (await runSave(ctx, () => repo.careerBreaks.put(next))) ? null : SAVE_FAILED
      },
      dismissBreak: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'career-break' && !b.card.breakId
            ? { kind: 'card', card: { type: 'career-break', dismissed: true } }
            : null
        ),
      async removeBreak(bid) {
        const had = get().breaks.find((b) => b.id === bid)
        if (!had) return
        if (!(await runSave(ctx, () => repo.careerBreaks.remove(bid)))) return
        set({ removedBreaks: new Map([...get().removedBreaks, [bid, had]]) })
      },
      async undoRemoveBreak(bid) {
        const had = get().removedBreaks.get(bid)
        if (!had) return
        if (!(await runSave(ctx, () => repo.careerBreaks.put(had)))) return
        const rest = new Map(get().removedBreaks)
        rest.delete(bid)
        set({ removedBreaks: rest })
      },
      async logInteraction(messageId) {
        const block = get()
          .conv?.messages.find((m) => m.id === messageId)
          ?.blocks.find((b) => b.kind === 'card' && b.card.type === 'interaction')
        if (block?.kind !== 'card' || block.card.type !== 'interaction' || block.card.lineId || get().busy) return
        const { contactId, kind, date } = block.card
        const c = get().contacts.find((x) => x.id === contactId)
        if (!c) return
        let lineId = ''
        const ok = await runSave(ctx, async () => {
          lineId = (await logLine(repo, c, { kind, date })).line.id
        })
        if (!ok) return
        await changeCard(messageId, (b) =>
          b.card.type === 'interaction' ? { kind: 'card', card: { ...b.card, lineId } } : null
        )
      },
      dismissInteraction: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'interaction' && !b.card.lineId
            ? { kind: 'card', card: { ...b.card, dismissed: true } }
            : null
        ),
      dismissContact: (messageId) =>
        changeCard(messageId, (b) =>
          b.card.type === 'contact' && !b.card.contactId ? { kind: 'card', card: { ...b.card, dismissed: true } } : null
        ),
      leaveOut: (messageId, key) =>
        changeDraft(docIn(messageId, 'draft'), (d) =>
          d.leftOut.includes(key) ? null : { ...d, leftOut: [...d.leftOut, key] }
        ),
      editDraft: (messageId, text) =>
        changeDraft(docIn(messageId, 'draft'), (d) => {
          const { edited: _e, ...rest } = d
          void _e
          const t = text
            ?.replace(/\r/g, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
            .slice(0, CONTACT_LIMITS.edit)
          return t ? { ...rest, edited: t } : rest
        }),
      async deleteMessage(messageId) {
        const conv = get().conv
        if (!conv || !get().saved || get().busy || get().step) return null
        const at = conv.messages.findIndex((m) => m.id === messageId)
        if (at < 0) return null
        const msg = conv.messages[at]
        const ok = await commit({
          ...conv,
          messages: conv.messages.filter((m) => m.id !== messageId),
          updatedAt: now()
        })
        return ok ? { msg, at } : null
      },
      async restoreMessage({ msg, at }) {
        const conv = get().conv
        if (!conv || conv.messages.some((m) => m.id === msg.id)) return
        const messages = [...conv.messages]
        messages.splice(Math.min(at, messages.length), 0, msg)
        await commit({ ...conv, messages, updatedAt: now() })
      },
      async draftCopied(messageId) {
        const id = docIn(messageId, 'draft')
        if (await saveDraft(id, (d) => (d.copiedOn ? null : { ...d, copiedOn: localDay(new Date()) }))) {
          await logActivity(repo, { kind: 'draft-copied', ref: { collection: 'drafts', id: id! } })
        }
      },
      answerDraft: (messageId, field, value) =>
        changeDraft(docIn(messageId, 'draft'), (d) => {
          const v = value.replace(/\s+/g, ' ').trim()
          if (field === 'appliedOn' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
          if (!v) return null
          return { ...d, [field]: v.slice(0, CONTACT_LIMITS.note) }
        }),
      saveFlagNote: (messageId, key, text) =>
        changeCard(messageId, (b) => {
          if (b.card.type !== 'flags') return null
          const rest = b.card.notes.filter((n) => n.key !== key)
          const t = text?.trim().slice(0, CONTACT_LIMITS.note)
          return { kind: 'card', card: { type: 'flags', notes: t ? [...rest, { key, text: t }] : rest } }
        }),
      stop() {
        reader?.getState().cancelImport()
        jobRun?.abort()
        // Stop on a Claude-written reply is said once (#345).
        if (claudeRun && !claudeRun.signal.aborted) announce(STOPPED)
        claudeRun?.abort()
        if (running) runner.stop(running)
      },
      async continueRun(runId) {
        const run = get().runs.get(runId)
        if (!run || get().stoppable) return
        // Continued while waiting on its questions: it goes on with the fits it can read, and asks nothing again.
        if (run.status === 'waiting') resumed.add(runId)
        await runBatch(async () => {
          const out = await runner.continue(runId)
          if (out.kind !== 'outdated') return out
          // Started by an older version: it ends here, keeping what it read, and the rest is read again from the start.
          await runner.leave(runId)
          const inputs = out.run.steps.flatMap((x) => (x.status !== 'done' && x.input ? [x.input] : []))
          return inputs.length ? runner.start(readJobsFlow, inputs, get().conv?.id) : out
        })
      },
      async leaveRun(runId) {
        await runner.leave(runId)
      },
      welcome() {
        const conv = get().conv
        return conv ? fromCoach(speaker(), engine.welcome(engineCtx())).blocks : []
      },
      suggestions: () => (get().saved || get().conv?.messages.length ? [] : engine.suggestions(engineCtx()).slice(0, 3))
    }
  })
}
