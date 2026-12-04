import { Fragment, useState, type ReactNode } from 'react'
import {
  Bubble,
  Button,
  Card,
  CheckedLine,
  CoachMessage,
  Divider,
  FileMessage,
  LeftOutLine,
  NextSteps,
  Note,
  PastedBlock,
  PersonMessage,
  QuickReplies,
  Sentence,
  UserMessage,
  focusSoon
} from '../../ui'
import type { Block, CoachId, Id, Message, ReplyId } from '../../model/types'
import type { MessageActions } from './actions'
import { AliasesCard, DirectionCard, FactsFoundCard, FirstWeekCard, RoutesCard, WellbeingCard } from './Cards'
import { BatchCard, FitCard, JobCard, QuestionCard, QuestionsCard, RunCard, WorkQuestionsCard } from './JobCards'
import { BridgeCard, BridgeOfferCard, GapsCard, HandoverCard, PathCard, PlanCard, RolesCard } from './SkillCards'
import { pathOfPlan } from '../../model/learning'
import { ShortlistCard } from './ShortlistCard'
import { SkillMapCard } from './SkillMapCard'
import { ContactCard, DraftCard, FlagsCard } from './DraftCards'
import { CredentialCard } from './CredentialCards'
import { BreakCard } from './BreakCards'
import { PitchCard } from './PitchCard'
import { ClaudeChatCard } from './ClaudeChatCard'
import { countsThings } from '../../domain/pace'
import { MORE_CARDS, moreCardsLabel } from '../messages'
import { ScreenPrepCard } from './ScreenPrepCard'
import { InterviewPrepCard, MockCard, StoryCard } from './InterviewCards'
import { InteractionCard, OutreachCard } from './NetworkingCards'
import { FirstNinetyCard } from './FirstNinetyCard'
import { OfferFormCard, OffersCard } from './OfferCards'
import { isListItem, richText } from './richText'
import { Chip, Gutter, needsOk, numberer, short, stateOf } from './Chip'
import { coachOf } from './coaches'
import { drawStep } from './nextSteps'
import {
  ADDED_KIND,
  BY_CAREEROS,
  BY_CLAUDE,
  GENERAL,
  NEXT_PICKED,
  NEXT_TITLE,
  PASTED_LINK,
  PASTED_TEXT,
  REPLIES,
  REPLY_WORDS,
  RETRY_KIND,
  RETRY_WORDS,
  REVIEW_IN_PROFILE,
  TRY_AGAIN,
  RULE_UNKNOWN,
  RULE_WORDS,
  TAGS_EXPLAINED,
  SOURCE_GONE,
  WELLBEING_KIND,
  YOU,
  aboutCoach,
  checkedAgainst,
  factsRead,
  joined,
  joinedWithBrief,
  leftOut
} from './copy'

function SourceCard({ sourceId, a }: { sourceId: Id; a: MessageActions }) {
  const name = a.sources.get(sourceId)
  const n = a.records.filter((r) => r.prov.sourceId === sourceId).length
  return (
    <Card
      kind={ADDED_KIND}
      title={name ?? SOURCE_GONE}
      actions={name ? <Button onClick={() => a.onGo('#/profile')}>{REVIEW_IN_PROFILE}</Button> : undefined}
    >
      {name && <p>{factsRead(n)}</p>}
    </Card>
  )
}

function CoachBlock({ block, msg, a }: { block: Block; msg: Message & { from: 'coach' }; a: MessageActions }) {
  switch (block.kind) {
    case 'sentences': {
      const num = numberer()
      // Drawn from the facts as they are now: a sentence that rests on a fact rejected or deleted since it was said
      // joins the left-out line, and its facts leave "Checked against" (design review P0 item 3).
      const gone = (id: Id) => stateOf(id, a) === 'rejected'
      // Quieter mode shows no counts (#343): a sentence that counts the person's things is left out of view.
      const kept = block.items.filter((s) => !s.facts.some(gone) && !(a.quiet && countsThings(s.text)))
      const dropped = block.items.filter((s) => s.facts.some(gone)).length
      const leftOutRules = [...block.leftOut, ...Array.from({ length: dropped }, () => ({ rule: 'rejected-record' }))]
      const against = block.checkedAgainst.filter((id) => !gone(id))
      return (
        <>
          {kept.length > 0 && (
            <Bubble>
              <p>
                {kept.map((s, i) => (
                  <Sentence
                    key={i}
                    gutter={s.facts.length ? <Gutter ids={s.facts} num={num} a={a} /> : GENERAL}
                    general={s.facts.length === 0}
                    facts={
                      s.facts.length ? (
                        <>
                          {s.facts.map((id) => (
                            <Chip key={id} id={id} a={a} />
                          ))}
                        </>
                      ) : undefined
                    }
                  >
                    {/* Claude's text is drawn as text: bold and list items only, never HTML (#335). */}
                    {block.by === 'claude' ? (
                      <span className={isListItem(s.text) ? 'chat-li' : undefined}>{richText(s.text)}</span>
                    ) : (
                      s.text
                    )}
                  </Sentence>
                ))}
              </p>
            </Bubble>
          )}
          {leftOutRules.length > 0 && !block.quiet && (
            <LeftOutLine summary={leftOut(leftOutRules.length)}>
              <ul>
                {leftOutRules.map((l, i) => (
                  <li key={i}>{RULE_WORDS[l.rule as keyof typeof RULE_WORDS] ?? RULE_UNKNOWN}</li>
                ))}
              </ul>
            </LeftOutLine>
          )}
          {against.length > 0 && (
            <CheckedLine onOpen={() => a.onChecks(against)}>
              {checkedAgainst(against.length, needsOk(against, a))}
            </CheckedLine>
          )}
        </>
      )
    }
    case 'card': {
      const card = block.card
      switch (card.type) {
        case 'source':
          return <SourceCard sourceId={card.sourceId} a={a} />
        case 'facts':
          return <FactsFoundCard sourceId={card.sourceId} a={a} />
        case 'first-week': {
          const plan = a.plans.get(card.planId)
          return plan?.kind === 'first-week' ? <FirstWeekCard msg={msg} done={plan.done} a={a} /> : null
        }
        case 'wellbeing':
          return <WellbeingCard msg={msg} dismissed={card.dismissed} a={a} />
        case 'direction':
          return <DirectionCard a={a} />
        case 'job':
          return <JobCard targetId={card.targetId} a={a} />
        case 'question':
          return <QuestionCard msg={msg} card={card} a={a} />
        case 'fit':
          return <FitCard targetId={card.targetId} first={a.firstSkip === `${msg.id}:${card.targetId}`} a={a} />
        case 'questions':
          return <QuestionsCard msg={msg} card={card} a={a} />
        case 'batch':
          return <BatchCard msg={msg} card={card} a={a} />
        case 'run':
          return <RunCard runId={card.runId} a={a} />
        case 'handover':
          return <HandoverCard msg={msg} card={card} a={a} />
        case 'story':
          return <StoryCard msg={msg} card={card} a={a} />
        case 'mock':
          return <MockCard msg={msg} card={card} a={a} />
        case 'interview-prep':
          return <InterviewPrepCard targetId={card.targetId} a={a} />
        case 'outreach':
          return <OutreachCard msg={msg} card={card} a={a} />
        case 'first-90':
          return <FirstNinetyCard msg={msg} card={card} a={a} />
        case 'offers':
          return <OffersCard a={a} />
        case 'offer-form':
          return <OfferFormCard msg={msg} card={card} a={a} />
        case 'gaps':
          return <GapsCard a={a} />
        case 'skill-map':
          return <SkillMapCard a={a} />
        case 'shortlist':
          return <ShortlistCard msg={msg} a={a} />
        case 'bridge':
          return <BridgeCard msg={msg} card={card} a={a} />
        case 'bridge-offer':
          return <BridgeOfferCard msg={msg} card={card} a={a} />
        case 'roles':
          return <RolesCard msg={msg} card={card} a={a} />
        case 'plan': {
          // A plan that became a learning path (format 4) shows its path: one set of ticks, the same as in Learn.
          const path = pathOfPlan(a.paths.values(), card.planId)
          if (path) return <PathCard path={path} a={a} />
          const plan = a.plans.get(card.planId)
          return plan?.kind === 'learning' ? <PlanCard msg={msg} card={plan} a={a} /> : null
        }
        case 'path': {
          const path = a.paths.get(card.pathId)
          return path ? <PathCard path={path} a={a} /> : null
        }
        case 'draft': {
          const draft = a.drafts.get(card.draftId)
          return draft && draft.kind !== 'pitch' ? (
            <DraftCard msg={msg} card={{ ...draft, kind: draft.kind }} a={a} />
          ) : null
        }
        case 'routes':
          return <RoutesCard />
        case 'screen-prep':
          return <ScreenPrepCard msg={msg} card={card} a={a} />
        case 'pitch': {
          const pitch = a.drafts.get(card.draftId)
          return pitch?.kind === 'pitch' ? <PitchCard msg={msg} pitch={pitch} a={a} /> : null
        }
        case 'contact':
          return <ContactCard msg={msg} card={card} a={a} />
        case 'interaction':
          return <InteractionCard msg={msg} card={card} a={a} />
        case 'flags':
          return <FlagsCard msg={msg} card={card} a={a} />
        case 'credential':
          return <CredentialCard msg={msg} card={card} a={a} />
        case 'aliases':
          return <AliasesCard recordId={card.recordId} a={a} />
        case 'career-break':
          return <BreakCard msg={msg} card={card} a={a} />
        case 'work-questions':
          return <WorkQuestionsCard a={a} />
        case 'claude-chat':
          return <ClaudeChatCard prompt={card.prompt} />
        case 'retry':
          return (
            <Card
              kind={RETRY_KIND}
              title={RETRY_WORDS[card.code] ?? RETRY_WORDS.failed}
              actions={
                <Button disabled={a.busy} onClick={() => a.onRetry(msg.id)}>
                  {TRY_AGAIN}
                </Button>
              }
            />
          )
      }
      return null
    }
    case 'replies': {
      // A button from before 2.5 with no words now ("Where are you searching?", #505) is left out.
      const options = block.options.filter((id) => REPLY_WORDS[id])
      if (!options.length) return null
      return (
        <QuickReplies
          // The support lines' button is named for what it is, never by a cut-off sentence (#437).
          label={options.includes('show-lines') ? WELLBEING_KIND : (questionOf(msg) ?? REPLIES)}
          // The welcome buttons have no default (PRD 6.2): none is drawn as the first choice.
          options={options.map((id, i) => ({
            id,
            label: REPLY_WORDS[id],
            primary: i === 0 && !block.picked && !id.startsWith('mood-')
          }))}
          picked={block.picked}
          stale={!block.picked && !!a.latestReplies && a.latestReplies !== msg.id}
          onPick={(id) => {
            if (!a.busy) a.onPick(msg.id, id as ReplyId)
          }}
        />
      )
    }
    case 'next': {
      // Drawn by code from each step's kind and the record it names (#516): a step whose record is gone isn't drawn,
      // and a why that rests on a fact rejected since is left off. Quieter mode shows the first step only (#343).
      const drawn = block.steps.flatMap((step, i) => {
        const d = drawStep(step, a)
        return d ? [{ i, step, d }] : []
      })
      const shown = a.quiet && block.picked === undefined ? drawn.slice(0, 1) : drawn
      return (
        <NextSteps
          title={NEXT_TITLE}
          pickedWords={NEXT_PICKED}
          steps={shown.map(({ i, step, d }) => {
            const why = step.why && !step.why.facts.some((id) => stateOf(id, a) === 'rejected') ? step.why : undefined
            return {
              id: String(i),
              label: d.label,
              why: why ? (
                <>
                  {why.text}
                  {why.facts.map((id) => (
                    <Fragment key={id}>
                      {' '}
                      <Chip id={id} a={a} />
                    </Fragment>
                  ))}
                </>
              ) : undefined
            }
          })}
          picked={block.picked === undefined ? undefined : String(block.picked)}
          // Only the conversation's last message can still be acted on.
          stale={a.lastMessage !== msg.id}
          onPick={(id) => {
            if (!a.busy) a.onNext(msg.id, Number(id))
          }}
        />
      )
    }
    case 'note':
      return <Note>{block.text}</Note>
    default:
      return null
  }
}

/** One message. Dividers and notes stand on their own line; the rest of a coach's blocks sit under its name. */
export function MessageView({
  msg,
  a,
  explainTags = false
}: {
  msg: Message
  a: MessageActions
  /** The first reply with fact tags in the conversation: it says once what they are (#461). */
  explainTags?: boolean
}) {
  const [more, setMore] = useState(false)
  if (msg.from === 'person') {
    return (
      <PersonMessage label={YOU}>
        {msg.blocks.map((b, i) => {
          if (b.kind === 'words') return <UserMessage key={i}>{b.text}</UserMessage>
          if (b.kind === 'pasted')
            return (
              <PastedBlock key={i} label={b.as === 'link' ? PASTED_LINK : PASTED_TEXT} mono={b.as === 'link'}>
                {b.as === 'link' ? b.text : short(b.text, 600)}
              </PastedBlock>
            )
          if (b.kind === 'file') return <FileMessage key={i} name={b.name} size={sizeOf(b.size)} />
          return null
        })}
      </PersonMessage>
    )
  }
  const coach = coachOf(msg.coach)
  const standalone = (b: Block) => b.kind === 'divider'
  const all = msg.blocks.filter((b) => !standalone(b))
  // Quieter mode (#343): the first card of an answer, the rest behind More. The Wellbeing card always shows, and so do
  // the returner's routes and break cards, which are whole answers on their own (#464).
  const cards = all.filter((b) => b.kind === 'card' && !['wellbeing', 'routes', 'career-break'].includes(b.card.type))
  const folded = a.quiet && !more ? new Set(cards.slice(1)) : new Set<Block>()
  const inner = all.filter((b) => !folded.has(b))
  const out: ReactNode[] = msg.blocks.filter(standalone).map((b, i) =>
    b.kind === 'divider' ? (
      <Divider key={`d${i}`} coach={b.coach}>
        {joinedLine(b.coach, !!b.brief)}
      </Divider>
    ) : null
  )
  if (inner.length)
    out.push(
      <CoachMessage
        key="m"
        coach={msg.coach}
        name={coach.name}
        initial={coach.initial}
        onInfo={() => a.onCoach(msg)}
        infoLabel={aboutCoach(coach.name)}
        // A wellbeing reply is fixed support, not something written from facts: it has no source line (#437).
        source={
          inner.some(isSupport)
            ? undefined
            : inner.some((b) => readByClaude(b) || wordedByClaude(b, a))
              ? BY_CLAUDE
              : BY_CAREEROS
        }
      >
        {inner.map((b, i) => (
          <Fragment key={i}>
            <CoachBlock block={b} msg={msg} a={a} />
          </Fragment>
        ))}
        {explainTags && <p className="hint chat-tags-help">{TAGS_EXPLAINED}</p>}
        {folded.size > 0 && (
          <div className="ui-actions">
            <Button
              size="sm"
              aria-label={moreCardsLabel}
              onClick={(e) => {
                // The button goes away: focus moves to the first card it showed (#463).
                const msgEl = e.currentTarget.closest('.ui-coach-msg')
                const before = msgEl?.querySelectorAll('.ui-card').length ?? 0
                setMore(true)
                focusSoon(() => {
                  const c = msgEl?.querySelectorAll<HTMLElement>('.ui-card')[before]
                  return c?.querySelector<HTMLElement>('h2, h3, h4') ?? c ?? null
                })
              }}
            >
              {MORE_CARDS}
            </Button>
          </div>
        )}
      </CoachMessage>
    )
  return <>{out}</>
}

const joinedLine = (id: CoachId, brief: boolean) => (brief ? joinedWithBrief : joined)(coachOf(id).name)

/**
 * A reply group's name: the question it answers, the last sentence the coach said before it, so a screen reader
 * hears "How are things right now?" rather than "Replies" (design review item 15).
 */
function questionOf(msg: Message): string | undefined {
  const said = msg.blocks.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : []))
  const last = said.at(-1)
  return last ? short(last, 120) : undefined
}

/**
 * True when a block shows something Claude read or wrote: the facts from a resume or link, a job and its fit read, or
 * sentences Claude wrote that code checked (#335).
 */
const readByClaude = (b: Block) =>
  (b.kind === 'sentences' && b.by === 'claude') ||
  (b.kind === 'card' && ['facts', 'source', 'job', 'fit', 'batch'].includes(b.card.type))

/** A draft or pitch whose sentences Claude wrote or worded, and code checked (#337, #344). */
const wordedByClaude = (b: Block, a: MessageActions) =>
  b.kind === 'card' &&
  (b.card.type === 'draft' || b.card.type === 'pitch') &&
  a.drafts?.get(b.card.draftId)?.by === 'claude'

/** True for the blocks of a wellbeing reply: the support card, or the button that shows it. */
const isSupport = (b: Block) =>
  (b.kind === 'card' && b.card.type === 'wellbeing') || (b.kind === 'replies' && b.options.includes('show-lines'))

/** A file's size in plain units. */
function sizeOf(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}
