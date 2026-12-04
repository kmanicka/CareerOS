import { useEffect, useRef, useState } from 'react'
import { Button, Card, Checklist, FactStatus, Field, Redline, Row, Rows, Spellings, Tag, focusSoon } from '../../ui'
import { labelOf } from '../../domain/labels'
import { firstWeekPlan } from '../../domain/firstWeek'
import type { FirstWeekItem, Id, Message, Rec } from '../../model/types'
import { bulkConfirmable, hasAliases, nameOf, reworded } from '../profile'
import type { MessageActions } from './actions'
import {
  ALL_CONFIRMED,
  CHANGE_ANSWERS,
  CONFIRM,
  CONFIRMED_WORD,
  CONFIRM_GROUP,
  DIRECTION_KIND,
  DIRECTION_SKIPPED,
  DIRECTION_TITLE,
  EDIT,
  FACTS_KIND,
  FIRST_WEEK_KIND,
  FIRST_WEEK_LABEL,
  FIRST_WEEK_TITLE,
  IM_SAFE,
  LIMITS_HINT,
  LIMITS_LABEL,
  LOOK_AT_A_JOB,
  ADD_MY_RESUME,
  REJECT,
  SAVE_ANSWERS,
  SHOW_LINES,
  WELLBEING_CARRY_ON,
  SKIP_QUESTIONS,
  SOURCE_GONE,
  UNCONFIRMED_WORD,
  UNDO,
  WANTS_LABEL,
  WELLBEING_DISMISSED,
  WELLBEING_KIND,
  wellbeingLines,
  WELLBEING_TITLE,
  allFrom,
  confirmGroup,
  confirmOne,
  editOne,
  factsTitle,
  fromSource,
  groupCount,
  moreFrom,
  quoted,
  FACTS_CAN_WAIT,
  showFacts,
  rejectOne,
  rejectedCount,
  rewordedNote,
  undoGroup,
  youWant,
  youWontAccept,
  ADDED_WORDS,
  CREDENTIALS_GROUP,
  REMOVED_WORDS,
  REWORDED,
  REWORDED_DIFF,
  ADD_SPELLING,
  ALIASES_GONE,
  ALIASES_KIND,
  OTHER_SPELLINGS,
  SPELLINGS_HINT,
  SPELLING_LABEL,
  otherSpellingsLabel,
  removeSpellingLabel,
  spellingsFor,
  ROUTE_IDS,
  ROUTE_WORDS,
  ROUTES_KIND,
  ROUTES_TITLE,
  WHAT_DOES_IT_MEAN
} from './copy'
import { ENGLISH_PHRASES, FROM_YOUR_RESUME, listedUnder } from '../messages'
import { groupFacts } from './facts'
import { Chip } from './Chip'
import { explainOf } from './glossary'
import { firstWeekItems } from './plans'

/**
 * A control inside this card, found again after the screen is drawn: focus moves there when the pressed one goes.
 * Keys are made from record ids, which hold no quotes.
 */
const inCard = (root: HTMLElement | null, key: string) => () =>
  [...(root?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])].find((el) => el.dataset.focus === key)

/** The facts whose name can have other spellings offered from Facts found: a role, a school and a credential (PRD 6.5). */
const SPELLED: Rec['kind'][] = ['position', 'education', 'credential']

const plainWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const sameWords = (a: string, b: string) => plainWords(a) === plainWords(b)
/** A phone-width screen, where Facts found starts as a short summary (#432). */
const narrow = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 480px)').matches

function FactRow({ r, a, root, group }: { r: Rec; a: MessageActions; root: () => HTMLElement | null; group: Id }) {
  const label = labelOf(r)
  const confirmed = r.prov.review === 'confirmed'
  // A fact Claude reworded is marked, and shows its words against the source's as a word diff (PRD 6.5).
  const changed = !!r.prov.changed && r.prov.review === 'unreviewed'
  return (
    <Row
      label={label}
      trailing={
        <>
          {changed && <Tag tone="marker">{REWORDED}</Tag>}
          <FactStatus state={confirmed ? 'confirmed' : 'unconfirmed'}>
            {confirmed ? CONFIRMED_WORD : UNCONFIRMED_WORD}
          </FactStatus>
          {!confirmed && (
            <Button
              size="sm"
              aria-label={confirmOne(label)}
              onClick={() => {
                a.onConfirm([r.id])
                focusSoon(inCard(root(), `edit:${r.id}`))
              }}
            >
              {CONFIRM}
            </Button>
          )}
          <Button size="sm" data-focus={`edit:${r.id}`} aria-label={editOne(label)} onClick={() => a.onFact(r.id)}>
            {EDIT}
          </Button>
          {SPELLED.includes(r.kind) && (
            <Button size="sm" disabled={a.busy} aria-label={spellingsFor(label)} onClick={() => a.onOfferAliases(r.id)}>
              {OTHER_SPELLINGS}
            </Button>
          )}
          {!confirmed && (
            <Button
              size="sm"
              aria-label={rejectOne(label)}
              onClick={() => {
                a.onReject(r.id)
                focusSoon(inCard(root(), `undo:${group}`), inCard(root(), `group:${group}`))
              }}
            >
              {REJECT}
            </Button>
          )}
        </>
      }
    >
      {changed ? (
        <div className="chat-reworded">
          <span className="chat-meta">{REWORDED_DIFF}</span>
          <Redline before={r.prov.quote} after={label} addedLabel={ADDED_WORDS} removedLabel={REMOVED_WORDS} />
        </div>
      ) : (
        <RoleQuote r={r} label={label} />
      )}
    </Row>
  )
}

/**
 * A fact's quote. A role listed under an employer shows its own lines, labelled "From your resume:", with the employer
 * line it sits under apart (#433). A quote that says just what the label says is read once, as the label (#432).
 */
function RoleQuote({ r, label }: { r: Rec; label: string }) {
  const q = (
    <q className="chat-quote" aria-hidden={sameWords(r.prov.quote, label) || undefined}>
      {quoted(r.prov.quote)}
    </q>
  )
  if (!r.prov.anchor) return q
  return (
    <span className="chat-quote-role">
      <span className="chat-meta">{FROM_YOUR_RESUME}</span> {q}
      <span className="chat-meta">{listedUnder(r.prov.anchor)}</span>
    </span>
  )
}

function FactRows({
  recs,
  title,
  a,
  root,
  group
}: {
  recs: Rec[]
  title: string
  a: MessageActions
  root: () => HTMLElement | null
  group: Id
}) {
  return (
    <Rows label={title}>
      {recs.map((r) => (
        <FactRow key={r.id} r={r} a={a} root={root} group={group} />
      ))}
    </Rows>
  )
}

/**
 * Facts found: the records read from one source, drawn from the records as they are now, so a fact confirmed or
 * rejected anywhere shows here. Confirm group confirms only facts in the source's own words (as Confirm all does on
 * Profile); a fact Claude reworded is confirmed one by one.
 */
export function FactsFoundCard({ sourceId, a }: { sourceId: Id; a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const [compact] = useState(narrow)
  const root = () => ref.current
  const name = a.sources.get(sourceId)
  if (!name)
    return (
      <div ref={ref}>
        <Card kind={FACTS_KIND} title={SOURCE_GONE} />
      </div>
    )
  // The person's name and contact line are not a fact to confirm here; Profile keeps them (#432).
  const recs = a.records.filter((r) => r.prov.sourceId === sourceId && r.kind !== 'person')
  const live = recs.filter((r) => r.prov.review !== 'rejected')
  const waiting = live.filter((r) => r.prov.review !== 'confirmed').length
  const groups = groupFacts(recs)
  return (
    <div ref={ref} className="chat-facts">
      <Card
        kind={
          <>
            {FACTS_KIND} <span className="chat-kind-from">{fromSource(name)}</span>
          </>
        }
        title={factsTitle(live.length, waiting)}
        {...explainOf('facts')}
      >
        {/* The conversation log announces a new message once. Its card heading says how many facts there are; the facts
            themselves are read when the person moves through them, never all at once as the card arrives (#423). */}
        <div aria-live="off" className="chat-facts-body">
          {waiting > 0 && <p className="chat-meta">{FACTS_CAN_WAIT}</p>}
          {groups.map((g) => {
            const title = g.credentials
              ? CREDENTIALS_GROUP
              : (g.role ?? (groups.length > 1 ? moreFrom(name) : allFrom(name)))
            const shown = g.recs.filter((r) => r.prov.review !== 'rejected')
            const rejected = g.recs.filter((r) => r.prov.review === 'rejected')
            const bulk = bulkConfirmable(shown).map((r) => r.id)
            const oneByOne = reworded(shown).length
            return (
              <section key={g.key} className="chat-facts-group" aria-label={title}>
                <div className="chat-facts-head">
                  <h4 data-focus={`group:${g.key}`}>
                    {title} <span className="chat-meta">{groupCount(shown.length)}</span>
                  </h4>
                  {bulk.length > 0 ? (
                    <Button
                      size="sm"
                      aria-label={confirmGroup(title)}
                      onClick={() => {
                        a.onConfirm(bulk)
                        focusSoon(inCard(root(), `group:${g.key}`))
                      }}
                    >
                      {CONFIRM_GROUP}
                    </Button>
                  ) : shown.length > 0 && oneByOne === 0 ? (
                    <FactStatus state="confirmed">{ALL_CONFIRMED}</FactStatus>
                  ) : null}
                </div>
                {oneByOne > 0 && <p className="chat-meta">{rewordedNote(oneByOne)}</p>}
                {shown.length > 0 &&
                  (compact ? (
                    <details className="chat-details">
                      <summary>{showFacts(shown.length)}</summary>
                      <FactRows recs={shown} title={title} a={a} root={root} group={g.key} />
                    </details>
                  ) : (
                    <FactRows recs={shown} title={title} a={a} root={root} group={g.key} />
                  ))}
                {rejected.length > 0 && (
                  <p className="chat-rejected">
                    {rejectedCount(rejected.length)} ·{' '}
                    <Button
                      size="sm"
                      variant="ghost"
                      data-focus={`undo:${g.key}`}
                      aria-label={undoGroup(rejected.length, title)}
                      onClick={() => {
                        a.onBringBack(rejected.map((r) => r.id))
                        focusSoon(inCard(root(), `group:${g.key}`))
                      }}
                    >
                      {UNDO}
                    </Button>
                  </p>
                )}
              </section>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

/**
 * Name aliases (PRD 6.5): the other spellings of one role's organisation, school or credential, drawn live from its
 * record. Add and Remove save through the profile store, so its rules hold here: no repeats, not the name itself, at
 * most 10. Each refusal shows under the box.
 */
export function AliasesCard({ recordId, a }: { recordId: Id; a: MessageActions }) {
  const rec = a.byId.get(recordId)
  if (!rec || rec.prov.review === 'rejected' || !hasAliases(rec))
    return (
      <Card kind={ALIASES_KIND}>
        <p>{ALIASES_GONE}</p>
      </Card>
    )
  const name = nameOf(rec)
  const aliases = rec.aliases ?? []
  return (
    <Card kind={ALIASES_KIND} title={name} {...explainOf('aliases')}>
      <Spellings
        title={otherSpellingsLabel(name)}
        items={aliases}
        hint={SPELLINGS_HINT}
        fieldLabel={SPELLING_LABEL}
        addLabel={ADD_SPELLING}
        removeLabel={removeSpellingLabel}
        onAdd={(x) => a.onAliases(rec.id, [...aliases, x])}
        onRemove={(x) =>
          void a.onAliases(
            rec.id,
            aliases.filter((y) => y !== x)
          )
        }
      />
    </Card>
  )
}

/**
 * The First-week plan: a fixed checklist (firstWeekPlan). "Work you're proud of" names the person's most recent
 * employer, with that record's chip. An item the person's data shows done is
 * ticked with why, and can't be unticked; the person's own ticks are saved with the plan.
 */
export function FirstWeekCard({ msg, done, a }: { msg: Message; done: FirstWeekItem[]; a: MessageActions }) {
  const plan = firstWeekPlan({
    records: a.records,
    sources: a.sourceKinds.map((kind) => ({ kind })),
    targets: [...a.targets.values()],
    done
  })
  const { role } = plan
  return (
    <Card kind={FIRST_WEEK_KIND} title={FIRST_WEEK_TITLE} className="chat-plan" {...explainOf('first-week')}>
      <Checklist
        label={FIRST_WEEK_LABEL}
        onChange={(id, on) => a.onPlan(msg.id, id as FirstWeekItem, on)}
        items={firstWeekItems(plan).map(({ id, done, label, why }) => ({
          id,
          checked: done,
          disabled: why !== undefined,
          label,
          meanwhile: why,
          action:
            id === 'resume' && !why ? (
              <Button size="sm" variant="primary" disabled={a.busy} onClick={() => a.onAsk('add-resume')}>
                {ADD_MY_RESUME}
              </Button>
            ) : id === 'job' ? (
              <Button size="sm" variant="primary" disabled={a.busy} onClick={() => a.onAsk('look-at-job')}>
                {LOOK_AT_A_JOB}
              </Button>
            ) : id === 'proud' && role ? (
              <Chip id={role.id} a={a} />
            ) : undefined
        }))}
      />
    </Card>
  )
}

/** Fixed support lines (PRD 9.6). "I'm safe" folds the card away; the lines stay one press away. */
export function WellbeingCard({ msg, dismissed, a }: { msg: Message; dismissed?: boolean; a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const lines = (
    <ul className="chat-lines">
      {wellbeingLines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  )
  if (dismissed)
    return (
      <div ref={ref}>
        <Card kind={WELLBEING_KIND}>
          <p>{WELLBEING_DISMISSED}</p>
          <details className="chat-details">
            <summary data-focus="lines">{SHOW_LINES}</summary>
            {lines}
          </details>
          <p>{WELLBEING_CARRY_ON}</p>
        </Card>
      </div>
    )
  return (
    <div ref={ref}>
      <Card
        kind={WELLBEING_KIND}
        title={WELLBEING_TITLE}
        actions={
          <Button
            onClick={() => {
              a.onSafe(msg.id)
              focusSoon(inCard(ref.current, 'lines'))
            }}
          >
            {IM_SAFE}
          </Button>
        }
      >
        {lines}
        <p>{WELLBEING_CARRY_ON}</p>
        <p className="muted">{ENGLISH_PHRASES}</p>
      </Card>
    </div>
  )
}

/**
 * What the 1.x first run asked first, as two optional questions: the role wanted and what the person won't accept.
 * The answers are the direction a fit read uses, saved where the first run saved them.
 */
export function DirectionCard({ a }: { a: MessageActions }) {
  const d = a.direction
  const [editing, setEditing] = useState(d === null)
  const [wants, setWants] = useState(d?.wants ?? '')
  const [limits, setLimits] = useState(d?.limits ?? '')
  const ref = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (!editing && moved.current) focusSoon(inCard(ref.current, 'change'))
  }, [editing])
  // A role picked on a Roles that fit card fills the empty box, so the two cards never disagree.
  const picked = d?.wants ?? ''
  useEffect(() => {
    if (picked) setWants((w) => w || picked)
  }, [picked])
  const save = async (skipped: boolean) => {
    // Skipping keeps an answer given before; with none, it is recorded as skipped, as the 1.x first run did.
    const ok =
      skipped && d
        ? true
        : await a.onDirection(
            skipped
              ? { wants: '', limits: '', skipped: true }
              : { wants: wants.trim(), limits: limits.trim(), skipped: false }
          )
    if (ok) {
      moved.current = true
      setEditing(false)
    }
  }
  return (
    <div ref={ref}>
      <Card kind={DIRECTION_KIND} title={DIRECTION_TITLE}>
        {editing ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (wants.trim() || limits.trim()) void save(false)
            }}
          >
            <Field label={WANTS_LABEL} value={wants} onChange={setWants} />
            <Field label={LIMITS_LABEL} hint={LIMITS_HINT} value={limits} onChange={setLimits} />
            <div className="ui-actions">
              <Button type="submit" variant="primary" disabled={!wants.trim() && !limits.trim()}>
                {SAVE_ANSWERS}
              </Button>
              <Button variant="ghost" onClick={() => void save(true)}>
                {SKIP_QUESTIONS}
              </Button>
            </div>
          </form>
        ) : (
          <>
            {d && !d.skipped && (d.wants || d.limits) ? (
              <ul className="chat-lines">
                {d.wants && <li>{youWant(d.wants)}</li>}
                {d.limits && <li>{youWontAccept(d.limits)}</li>}
              </ul>
            ) : (
              <p>{DIRECTION_SKIPPED}</p>
            )}
            <div className="ui-actions">
              <Button data-focus="change" onClick={() => setEditing(true)}>
                {CHANGE_ANSWERS}
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

/**
 * The routes back in after a break (#339, PRD 9.7, D6): four routes in fixed words for the US, each with "What does
 * this mean?". No programme, employer or figure is named.
 */
export function RoutesCard() {
  const words = ROUTE_WORDS
  return (
    <Card kind={ROUTES_KIND} title={ROUTES_TITLE}>
      <ul className="chat-routes">
        {ROUTE_IDS.map((id) => (
          <li key={id}>
            <strong>{words[id].name}</strong> {words[id].short}
            <details className="chat-details">
              {/* The visible words start the name, so voice control finds it; the route's name follows, unseen. */}
              <summary>
                {WHAT_DOES_IT_MEAN}
                <span className="sr-only"> {words[id].name}</span>
              </summary>
              <p>{words[id].what}</p>
            </details>
          </li>
        ))}
      </ul>
    </Card>
  )
}
