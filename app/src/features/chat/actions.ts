import type { ReactNode } from 'react'
import type { BreakFields } from '../../domain/breaks'
import type { ContactFields } from '../../domain/contacts'
import type { DealBreakerCheck } from '../../domain/dealBreakers'
import type {
  CareerBreak,
  Contact,
  Direction,
  Draft,
  EligibilityAnswer,
  FirstWeekItem,
  FitRead,
  GateAnswer,
  Id,
  Interviewer,
  Offer,
  Message,
  Notice,
  LearningPath,
  Plan,
  Rec,
  ReplyId,
  Review,
  Run,
  Source,
  Story,
  Target
} from '../../model/types'

/** A contact's fields as the person left them on a card. */
export type { ContactFields }

/** What a message needs from the screen: the live records and what happens on a press. */
export interface MessageActions {
  byId: Map<Id, Rec>
  /** The first Skip in the conversation, as `messageId:targetId` (or `messageId:batch`): the one that shows the skip line. */
  firstSkip: string | null
  /** The newest message with replies: older groups can't be picked any more (#219). */
  latestReplies: Id | null
  records: Rec[]
  /** The career breaks the person recorded, for Things a reader may ask about. */
  breaks: CareerBreak[]
  sources: Map<Id, string>
  /** The kind of each source, for the First-week plan. */
  sourceKinds: Source['kind'][]
  /** What the person said they want and won't accept; null until answered or skipped. */
  direction: Direction | null
  /** The notice period the person gave before 2.5, as screen prep shows it. */
  noticePeriod?: Notice
  onFact(id: Id): void
  onChecks(ids: Id[]): void
  onCoach(coach: Message & { from: 'coach' }): void
  onPick(messageId: Id, reply: ReplyId): void
  /** The conversation's last message: only its next steps can still be picked (#516). */
  lastMessage: Id | null
  /** A next step pressed, by its place in the message's list: the list locks, then the step runs. */
  onNext(messageId: Id, step: number): void
  /** Quieter mode (#343): one card per answer, the rest behind More, and no counting sentences. */
  quiet?: boolean
  /** "Try again" on a Claude-written reply that failed (#335). */
  onRetry(messageId: Id): void
  /** Opens a text in the side panel to read at full width, as the Pitch card's Open does (#337). */
  onOpenText(title: string, text: string): void
  /** Sends a suggested message, as a card's button does ("Look at a job"). */
  onAsk(reply: ReplyId): void
  onGo(hash: string): void
  onConfirm(ids: Id[]): void
  onReject(id: Id): void
  onBringBack(ids: Id[]): void
  /** The plans and drafts the cards point at, drawn live. */
  plans: Map<Id, Plan>
  /** Learning paths, by id: a path card's, and those learning plans became (#530). */
  paths: Map<Id, LearningPath>
  drafts: Map<Id, Draft>
  onPlan(messageId: Id, item: FirstWeekItem, done: boolean): void
  onSafe(messageId: Id): void
  onDirection(d: Direction): Promise<boolean>
  /** The jobs the cards point at, their latest fit reads, the answers about must-haves, and today. */
  targets: Map<Id, Target>
  fits: Map<Id, FitRead>
  answers: EligibilityAnswer[]
  today: Date
  /** The job this conversation is about, if it is a job's conversation. */
  jobId: Id | null
  /** Jobs removed from a card in this session that Undo can put back, with their titles. */
  undoable: Map<Id, string>
  onReadFit(targetId: Id): void
  onAnswer(messageId: Id, targetId: Id, check: DealBreakerCheck | 'must', key: string, answer: GateAnswer): void
  /** Getting started's work permit questions, kept for every job. */
  onWorkAnswer(check: 'work' | 'sponsor', answer: 'yes' | 'no'): void
  /** A gap's question on the Fit read card: a degree's Yes, No or Not sure, or the roles that count toward years. */
  onGapAnswer(targetId: Id, requirementId: Id, answer: GateAnswer, roles?: Id[]): void
  onOpenJob(targetId: Id): void
  onTalk(targetId: Id): void
  onTailor(targetId: Id): void
  onRemoveJob(targetId: Id): void
  onUndoRemove(targetId: Id): void
  /** The runs the Continue cards draw, and their Continue and Leave it. */
  runs: Map<Id, Run>
  onContinueRun(runId: Id): void
  onLeaveRun(runId: Id): void
  /** The Skill coach's cards: a hand-over pick, an action on a gap, your words, and a learning plan's steps. */
  onHandover(messageId: Id, choice: 'switch' | 'stay'): void
  onGap(action: 'describe' | 'plan', key: string): void
  onSaveBridge(messageId: Id, text: string): Promise<string | null>
  onDismissBridge(messageId: Id): void
  /** The Bridge offer: a role's "Say this in <field> words?", and Not now. */
  onBridgeRole(messageId: Id, recordId: Id): void
  onDismissBridgeOffer(messageId: Id): void
  onAimFor(messageId: Id, title: string): Promise<boolean>
  onDismissRoles(messageId: Id): void
  onPlanStep(messageId: Id, step: number, done: boolean): void
  onRemovePlan(messageId: Id, removed: boolean): void
  /** Ticks a learning path's step (#530). */
  onPathStep(pathId: Id, stepId: string, done: boolean): void
  /** The contacts the person added, and those removed from a card in this session that Undo can put back. */
  contacts: Contact[]
  removedContacts: Map<Id, Contact>
  onAddContact(messageId: Id, f: ContactFields): Promise<string | null>
  onUpdateContact(id: Id, f: ContactFields): Promise<string | null>
  onRemoveContact(id: Id): void
  onUndoContact(id: Id): void
  onDismissContact(messageId: Id): void
  /** The Log card (#525): save it to the network log, or not. */
  onLogInteraction(messageId: Id): Promise<void>
  onDismissInteraction(messageId: Id): void
  /** The Credential card: save its form (null when saved, else why not), close it, remove and undo (PRD 6.5). */
  removedFacts: Map<Id, Review>
  onAddCredential(messageId: Id, values: Record<string, string>): Promise<string | null>
  onDismissCredential(messageId: Id): void
  onRemoveCredential(id: Id): void
  onUndoCredential(id: Id): void
  /** Name aliases: "Other spellings" on a fact in Facts found, and the card's saved list (null when saved, else why not). */
  onOfferAliases(recordId: Id): void
  onAliases(recordId: Id, aliases: string[]): Promise<string | null>
  /** The Career break card: save its form or a change (null when saved, else why not), close it, remove and undo. */
  removedBreaks: Map<Id, CareerBreak>
  onAddBreak(messageId: Id, f: BreakFields): Promise<string | null>
  /** Saved interview stories (#354), drawn live on their cards. */
  stories: Map<Id, Story>
  onSaveStory(messageId: Id): Promise<string | null>
  onEditStory(storyId: Id, parts: Story['parts']): Promise<string | null>
  onRemoveStory(messageId: Id): void
  onUndoRemoveStory(messageId: Id): void
  onMockAnswer(messageId: Id, turn: number, text: string): Promise<void>
  onMockStop(messageId: Id): void
  onPrepStory(targetId: Id, requirementId: Id): void
  onPrepPractise(targetId: Id, interviewer: Interviewer): void
  /** On a First 90 days card (#361): saves the plan, then ticks or unticks one of its steps by id. */
  onSaveFirst90(messageId: Id): Promise<void>
  onFirst90Step(messageId: Id, step: string, done: boolean): void
  onOutreachMark(
    messageId: Id,
    step: { targetId?: Id; way: string; contactId?: Id },
    as: 'done' | 'pass',
    checkBackOn?: string
  ): Promise<void>
  onOutreachDraft(messageId: Id, step: { targetId?: Id; way: string; contactId?: Id }): void
  /** The person's offers (#358), drawn live on the comparison card. */
  offers: Map<Id, Offer>
  onSaveOffer(
    messageId: Id,
    fields: Pick<
      Offer,
      'company' | 'role' | 'targetId' | 'items' | 'level' | 'refreshers' | 'severance' | 'changeOfControl' | 'retention'
    >
  ): Promise<string | null>
  onDismissOffer(messageId: Id): void
  onOfferForm(offerId?: Id): void
  onRemoveOffer(offerId: Id): void
  onUndoRemoveOffer(offerId: Id): void
  onUpdateBreak(id: Id, f: BreakFields): Promise<string | null>
  onDismissBreak(messageId: Id): void
  onRemoveBreak(id: Id): void
  onUndoBreak(id: Id): void
  /** A draft: leave out a sentence, the person's edit (null undoes it), and what only the person can say. */
  onLeaveOut(messageId: Id, key: string): void
  onEditDraft(messageId: Id, text: string | null): void
  onAnswerDraft(messageId: Id, field: 'appliedOn' | 'newThing', value: string): void
  onDraftCopied(messageId: Id): void
  /** The person's own explanation of a flag a recruiter will see, or null to remove it. */
  onFlagNote(messageId: Id, key: string, text: string | null): void
  /** Opens something in the side panel under its own title. */
  onPanel(title: string, body: ReactNode): void
  /** Replies can't be picked while the coach is busy. */
  busy: boolean
}
