import { useRef, useState } from 'react'
import { Button, Card, Checklist, Field, Row, Rows, Tag, TextArea, focusSoon } from '../../ui'
import { labelOf } from '../../domain/labels'
import type { CoachId, Id, LearningPath, Message } from '../../model/types'
import type { MessageActions } from './actions'
import { Chip } from './Chip'
import { explainOf } from './glossary'
import { pathItems, planWeeks } from './plans'
import { pathHash } from '../../router'
import { coachOf } from './coaches'
import type { SuggestedRole } from '../../domain/roles'
import {
  BRIDGE_DISMISSED,
  BRIDGE_GONE,
  BRIDGE_HINT,
  BRIDGE_KIND,
  BRIDGE_OFFER_DISMISSED,
  BRIDGE_OFFER_DONE,
  BRIDGE_OFFER_LABEL,
  BRIDGE_OFFER_TITLE,
  BRIDGE_ROLE_TITLE,
  NOT_NOW,
  fieldOf,
  sayRoleIn,
  sayThisIn,
  DESCRIBE_IT,
  DISMISS,
  EDIT,
  GAPS_KIND,
  GAPS_LABEL,
  GAP_KINDS,
  HANDOVER_KIND,
  handoverNote,
  handoverTitle,
  IN_YOUR_WORDS,
  MAKE_PLAN,
  MEANWHILE,
  NEEDS_JOBS,
  NO_GAPS,
  NO_GAPS_TITLE,
  NO_JOBS_TITLE,
  NO_READS,
  NO_READS_TITLE,
  OPEN,
  OPEN_PLAN,
  PLAN_KIND,
  PATH_KIND,
  OPEN_IN_LEARN,
  openInLearn,
  PLAN_LABEL,
  PLAN_REMOVED,
  REMOVE,
  REPLY_WORDS,
  RETHINK,
  SAVED_WORDS,
  SAVE_AS_MINE,
  STAY,
  SWITCH,
  UNDO,
  YOUR_FACT,
  bridgeTitle,
  editWords,
  forGap,
  gapCount,
  gapsTitle,
  moreGaps,
  planFor,
  planTitle,
  removePlan,
  savedJobs,
  stayWith,
  switchTo,
  undoPlan,
  unreadJobs,
  GAP_REASSURE,
  SUGGESTED_LABEL,
  SUGGESTED_NOTE,
  SUGGESTED_TAG,
  wordingLabel,
  AIM,
  BECAUSE,
  DISMISS_ROLES,
  ROLES_DISMISSED,
  ROLES_KIND,
  ROLES_NONE,
  ROLES_REASSURE,
  ROLES_TITLE,
  ROLE_TITLE_LABEL,
  aimLabel,
  aimingFor,
  editRoleLabel
} from './copy'
import { offerRoles, rolesToSuggest } from './facts'
import { gapsAcross, listOf, type Gap } from './skill'

/** A control inside this card, found again after the screen is drawn. Keys are fixed words. */
const inCard = (root: HTMLElement | null, key: string) => () =>
  [...(root?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])].find((el) => el.dataset.focus === key)

/** The most gaps the card lists; the rest are counted. */
const SHOWN = 5

/**
 * Hand-over (PRD 6.6): the only way a coach suggests a switch. Switch brings the other coach in to answer the waiting
 * question; Stay gets a short answer from this one. The pick is saved, and both stay readable and focusable after it.
 */
export function HandoverCard({
  msg,
  card,
  a
}: {
  msg: Message & { from: 'coach' }
  card: { to: CoachId; choice?: 'switch' | 'stay' }
  a: MessageActions
}) {
  const to = coachOf(card.to)
  const from = coachOf(msg.coach)
  const locked = !!card.choice || a.busy
  const pick = (choice: 'switch' | 'stay') => {
    if (!locked) a.onHandover(msg.id, choice)
  }
  return (
    <Card
      kind={HANDOVER_KIND}
      title={handoverTitle(to.name)}
      actions={
        <>
          <span data-coach={to.id} className="chat-scope">
            <Button
              variant={card.choice ? undefined : 'primary'}
              aria-label={switchTo(to.name)}
              aria-pressed={card.choice ? card.choice === 'switch' : undefined}
              aria-disabled={locked || undefined}
              onClick={() => pick('switch')}
            >
              {SWITCH}
            </Button>
          </span>
          <Button
            aria-label={stayWith(from.name)}
            aria-pressed={card.choice ? card.choice === 'stay' : undefined}
            aria-disabled={locked || undefined}
            onClick={() => pick('stay')}
          >
            {STAY}
          </Button>
        </>
      }
    >
      <p className="chat-meta">{handoverNote(to.scope)}</p>
    </Card>
  )
}

function GapRow({ g, of, a }: { g: Gap; of: number; a: MessageActions }) {
  const action =
    g.kind === 'related'
      ? { words: DESCRIBE_IT, run: () => a.onGap('describe', g.key), primary: true }
      : g.kind === 'learnable'
        ? { words: MAKE_PLAN, run: () => a.onGap('plan', g.key), primary: false }
        : g.kind === 'role'
          ? { words: RETHINK, run: () => a.onAsk('rethink-targets'), primary: false }
          : null
  return (
    <Row label={g.text} trailing={<Tag tone={g.kind === 'related' ? 'coach' : 'neutral'}>{GAP_KINDS[g.kind]}</Tag>}>
      <span>{gapCount(g.must, g.nice, of)}</span>
      {action && (
        <span className="chat-gap-action">
          <Button
            size="sm"
            variant={action.primary ? 'primary' : undefined}
            disabled={a.busy}
            aria-label={forGap(action.words, g.text)}
            onClick={action.run}
          >
            {action.words}
          </Button>
        </span>
      )}
    </Row>
  )
}

/**
 * Gaps across jobs: the requirements no fact meets, across every saved job's latest fit read, drawn live. Must-haves
 * first, each with how many jobs ask for it and its kind in words, and the one action that kind allows.
 */
export function GapsCard({ a }: { a: MessageActions }) {
  const view = gapsAcross([...a.targets.values()], a.fits, a.records, a.answers)
  const kind = (
    <>
      {GAPS_KIND} {view.jobs > 0 && <span className="chat-kind-from">{savedJobs(view.jobs)}</span>}
    </>
  )
  if (!view.jobs)
    return (
      <Card kind={kind} title={NO_JOBS_TITLE}>
        <p>{NEEDS_JOBS}</p>
      </Card>
    )
  const unread = view.jobs - view.read
  if (!view.read || !view.gaps.length)
    return (
      <Card
        kind={kind}
        title={view.read ? NO_GAPS_TITLE : NO_READS_TITLE}
        actions={<Button onClick={() => a.onGo('#/targets')}>{REPLY_WORDS['open-jobs']}</Button>}
      >
        <p>{view.read ? NO_GAPS : NO_READS}</p>
        {view.read > 0 && unread > 0 && <p className="chat-meta">{unreadJobs(unread)}</p>}
      </Card>
    )
  const shown = view.gaps.slice(0, SHOWN)
  return (
    <Card
      kind={kind}
      title={gapsTitle(shown.length)}
      className="chat-gaps"
      reassure={GAP_REASSURE}
      {...explainOf('gaps')}
    >
      <Rows label={GAPS_LABEL}>
        {shown.map((g) => (
          <GapRow key={g.key} g={g} of={view.read} a={a} />
        ))}
      </Rows>
      {view.gaps.length > SHOWN && <p className="chat-meta">{moreGaps(view.gaps.length - SHOWN)}</p>}
      {unread > 0 && <p className="chat-meta">{unreadJobs(unread)}</p>}
    </Card>
  )
}

/**
 * Bridge wording (PRD decision 2): the person's fact beside their own wording of it for a new field. It saves through
 * the profile's own path, so the same check runs: ordinary and job words are free, a new figure, name or title is not.
 */
export function BridgeCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { recordId: Id; gap?: string; savedId?: Id; dismissed?: boolean; suggested?: string[] }
  a: MessageActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const rec = a.byId.get(card.recordId)
  const saved = card.savedId ? a.byId.get(card.savedId) : undefined
  // A role from the Bridge offer has no gap.
  const title = card.gap ? bridgeTitle(card.gap) : BRIDGE_ROLE_TITLE
  if (!rec || (rec.prov.review === 'rejected' && !saved))
    return (
      <Card kind={BRIDGE_KIND} title={title}>
        <p>{BRIDGE_GONE}</p>
      </Card>
    )
  const fact = (
    <div className="chat-bridge-side">
      <span className="chat-bridge-label">{YOUR_FACT}</span>
      <div className="chat-bridge-orig">
        {labelOf(rec)} <Chip id={rec.id} a={a} />
      </div>
    </div>
  )
  if (card.savedId)
    return (
      <div ref={ref}>
        <Card
          kind={BRIDGE_KIND}
          title={title}
          {...explainOf('bridge')}
          actions={
            saved ? (
              <Button data-focus="edit" aria-label={editWords(labelOf(saved))} onClick={() => a.onFact(saved.id)}>
                {EDIT}
              </Button>
            ) : undefined
          }
        >
          <div className="chat-bridge">
            {fact}
            <div className="chat-bridge-side">
              <span className="chat-bridge-label">{SAVED_WORDS}</span>
              <div className="chat-bridge-orig">
                {saved ? labelOf(saved) : BRIDGE_GONE} {saved && <Chip id={saved.id} a={a} />}
              </div>
            </div>
          </div>
        </Card>
      </div>
    )
  if (card.dismissed)
    return (
      <div ref={ref}>
        <Card kind={BRIDGE_KIND} title={title}>
          <p data-focus="dismissed">{BRIDGE_DISMISSED}</p>
        </Card>
      </div>
    )
  return (
    <div ref={ref}>
      <Card
        kind={BRIDGE_KIND}
        title={title}
        {...explainOf('bridge')}
        actions={
          <>
            <Button
              variant="primary"
              disabled={a.busy}
              onClick={async () => {
                const why = await a.onSaveBridge(msg.id, text)
                setProblem(why)
                if (!why) focusSoon(inCard(ref.current, 'edit'))
              }}
            >
              {SAVE_AS_MINE}
            </Button>
            <Button
              variant="ghost"
              disabled={a.busy}
              onClick={() => {
                a.onDismissBridge(msg.id)
                focusSoon(inCard(ref.current, 'dismissed'))
              }}
            >
              {DISMISS}
            </Button>
          </>
        }
      >
        <div className="chat-bridge">
          {fact}
          <div className="chat-bridge-side">
            <TextArea label={IN_YOUR_WORDS} minRows={2} value={text} onChange={setText} hint={BRIDGE_HINT} />
            {card.suggested && card.suggested.length > 0 && (
              // Claude's wordings, each already through the Bridge check (#336): picking one only fills the box.
              <div className="chat-suggest" role="group" aria-label={SUGGESTED_LABEL}>
                <span className="chat-bridge-label">{SUGGESTED_LABEL}</span>
                <ul>
                  {card.suggested.map((w) => (
                    <li key={w}>
                      <button
                        type="button"
                        className="chat-suggestion"
                        aria-label={wordingLabel(w)}
                        onClick={() => setText(w)}
                      >
                        <Tag tone="outline">{SUGGESTED_TAG}</Tag> {w}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="chat-meta">{SUGGESTED_NOTE}</p>
              </div>
            )}
            {problem && (
              <p className="chat-meta" role="alert">
                {problem}
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}

/**
 * The Bridge offer (PRD 6.2 step 5): up to three of the source's roles, newest first, each with "Say this in <field>
 * words?", which adds a Your words card for that role. Drawn live, so a role that gets a plain-words title or saved
 * "your words" drops out. Not now folds it to one line.
 */
export function BridgeOfferCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { sourceId: Id; dismissed?: boolean }
  a: MessageActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  if (card.dismissed)
    return (
      <div ref={ref}>
        <Card kind={BRIDGE_KIND}>
          <p data-focus="dismissed">{BRIDGE_OFFER_DISMISSED}</p>
        </Card>
      </div>
    )
  const roles = offerRoles(a.records, card.sourceId)
  const field = fieldOf(a.direction?.wants)
  return (
    <div ref={ref}>
      <Card
        kind={BRIDGE_KIND}
        title={BRIDGE_OFFER_TITLE}
        {...explainOf('bridge-offer')}
        actions={
          roles.length ? (
            <Button
              variant="ghost"
              onClick={() => {
                a.onDismissBridgeOffer(msg.id)
                focusSoon(inCard(ref.current, 'dismissed'))
              }}
            >
              {NOT_NOW}
            </Button>
          ) : undefined
        }
      >
        {roles.length ? (
          <ul className="chat-roles" aria-label={BRIDGE_OFFER_LABEL}>
            {roles.map((r) => (
              <li key={r.id} className="chat-role">
                <span className="chat-role-title">
                  {labelOf(r)} <Chip id={r.id} a={a} />
                </span>
                <div className="ui-actions">
                  <Button
                    variant="primary"
                    disabled={a.busy}
                    aria-label={sayRoleIn(labelOf(r), field)}
                    onClick={() => a.onBridgeRole(msg.id, r.id)}
                  >
                    {sayThisIn(field)}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>{BRIDGE_OFFER_DONE}</p>
        )}
      </Card>
    </div>
  )
}

/** The plan's weeks, each with its search step, as the card and the side panel show them. */
function planItems(card: { gap: string; targetIds: Id[] }, a: MessageActions) {
  return planWeeks(card, [...a.targets.values()])
}

/**
 * A learning plan for one gap: three weeks from fixed templates, each tied to the gap and the jobs that ask for it, and
 * each with a "Meanwhile" search step from the person's own jobs, so learning never replaces the search. No course,
 * provider or link. Ticks are saved with the conversation.
 */
export function PlanCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { gap: string; targetIds: Id[]; done: number[]; removed?: boolean }
  a: MessageActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  if (card.removed)
    return (
      <div ref={ref}>
        <Card
          kind={PLAN_KIND}
          actions={
            <Button
              aria-label={undoPlan(card.gap)}
              onClick={() => {
                a.onRemovePlan(msg.id, false)
                focusSoon(inCard(ref.current, 'open'))
              }}
            >
              {UNDO}
            </Button>
          }
        >
          <p data-focus="removed">{PLAN_REMOVED}</p>
        </Card>
      </div>
    )
  const { companies, weeks } = planItems(card, a)
  const title = planTitle(card.gap, weeks.length)
  // Once the person has accepted a job, the weeks have no search step (#361).
  const meanwhile = (m?: string) =>
    m ? (
      <>
        <b>{MEANWHILE}</b> {m}
      </>
    ) : undefined
  return (
    <div ref={ref}>
      <Card
        kind={PLAN_KIND}
        title={title}
        className="chat-plan"
        {...explainOf('plan')}
        actions={
          <>
            <Button
              data-focus="open"
              aria-label={OPEN_PLAN}
              onClick={() =>
                a.onPanel(
                  title,
                  <ol className="chat-plan-panel">
                    {weeks.map((w) => (
                      <li key={w.step}>
                        {w.step} <span className="chat-meta">{meanwhile(w.meanwhile)}</span>
                      </li>
                    ))}
                  </ol>
                )
              }
            >
              {OPEN}
            </Button>
            <Button
              variant="ghost"
              aria-label={removePlan(card.gap)}
              onClick={() => {
                a.onRemovePlan(msg.id, true)
                focusSoon(inCard(ref.current, 'removed'))
              }}
            >
              {REMOVE}
            </Button>
          </>
        }
      >
        {companies.length > 0 && <p className="chat-meta">{planFor(listOf(companies))}</p>}
        <Checklist
          label={PLAN_LABEL}
          onChange={(id, on) => a.onPlanStep(msg.id, Number(id), on)}
          items={weeks.map((w, i) => ({
            id: String(i),
            checked: card.done.includes(i),
            label: w.step,
            meanwhile: meanwhile(w.meanwhile)
          }))}
        />
      </Card>
    </div>
  )
}

/**
 * A learning path made in the conversation, or the path a learning plan became (#530): its steps by week, each week
 * with its search step from the person's own jobs, so learning never replaces the search. A tick here is the same saved
 * change as a tick in Learn or on Today. Hours, resources and removing it are on its page in Learn.
 */
export function PathCard({ path, a }: { path: LearningPath; a: MessageActions }) {
  const targets = [...a.targets.values()]
  const companies = path.targetIds.flatMap((id) => a.targets.get(id)?.company ?? [])
  return (
    <Card
      kind={PATH_KIND}
      title={path.goal}
      className="chat-plan"
      {...explainOf('plan')}
      actions={
        <a className="btn" href={pathHash(path.id)} aria-label={openInLearn(path.goal)}>
          {OPEN_IN_LEARN}
        </a>
      }
    >
      {companies.length > 0 && <p className="chat-meta">{planFor(listOf(companies))}</p>}
      <Checklist
        label={PLAN_LABEL}
        onChange={(id, on) => a.onPathStep(path.id, id, on)}
        items={pathItems(path, targets).map((it) => ({
          id: it.id,
          checked: it.done,
          label: it.label,
          meanwhile: it.meanwhile ? (
            <>
              <b>{MEANWHILE}</b> {it.meanwhile}
            </>
          ) : undefined
        }))}
      />
    </Card>
  )
}

/** One proposed role: its title, the facts behind it, and Aim for this or Edit (the edited title is aimed for). */
function RoleRow({ role, a, onAim }: { role: SuggestedRole; a: MessageActions; onAim: (title: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(role.title)
  return (
    <li className="chat-role">
      {editing ? (
        <form
          className="chat-role-edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (title.trim()) onAim(title)
          }}
        >
          <Field label={ROLE_TITLE_LABEL} value={title} onChange={setTitle} />
          <Button type="submit" variant="primary" disabled={a.busy || !title.trim()} aria-label={aimLabel(title)}>
            {AIM}
          </Button>
        </form>
      ) : (
        <>
          <span className="chat-role-title">{role.title}</span>
          <div className="ui-actions">
            <Button
              variant="primary"
              disabled={a.busy}
              aria-label={aimLabel(role.title)}
              onClick={() => onAim(role.title)}
            >
              {AIM}
            </Button>
            <Button variant="ghost" aria-label={editRoleLabel(role.title)} onClick={() => setEditing(true)}>
              {EDIT}
            </Button>
          </div>
        </>
      )}
      <p className="chat-role-from">
        <span className="chat-bridge-label">{BECAUSE}</span>{' '}
        {role.factIds.map((id) => (
          <Chip key={id} id={id} a={a} />
        ))}
      </p>
    </li>
  )
}

/**
 * Roles that fit (PRD 6.2 step 6): the person's own recent titles (suggestRoles), each with the facts behind it. Aim for this saves the title, perhaps edited, as the role wanted; Dismiss keeps nothing.
 */
export function RolesCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { picked?: string; dismissed?: boolean }
  a: MessageActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  const roles = rolesToSuggest(a.records)
  const body = card.picked ? (
    <p data-focus="picked">{aimingFor(card.picked)}</p>
  ) : card.dismissed ? (
    <p data-focus="dismissed">{ROLES_DISMISSED}</p>
  ) : roles.length ? (
    <ul className="chat-roles">
      {roles.map((r) => (
        <RoleRow
          key={r.title}
          role={r}
          a={a}
          onAim={async (t) => {
            if (await a.onAimFor(msg.id, t)) focusSoon(inCard(ref.current, 'picked'))
          }}
        />
      ))}
    </ul>
  ) : (
    <p>{ROLES_NONE}</p>
  )
  return (
    <div ref={ref}>
      <Card
        kind={ROLES_KIND}
        title={ROLES_TITLE}
        reassure={roles.length ? ROLES_REASSURE : undefined}
        {...explainOf('roles')}
        actions={
          !card.picked && !card.dismissed && roles.length ? (
            <Button
              variant="ghost"
              aria-label={DISMISS_ROLES}
              onClick={() => {
                a.onDismissRoles(msg.id)
                focusSoon(inCard(ref.current, 'dismissed'))
              }}
            >
              {DISMISS}
            </Button>
          ) : undefined
        }
      >
        {body}
      </Card>
    </div>
  )
}
