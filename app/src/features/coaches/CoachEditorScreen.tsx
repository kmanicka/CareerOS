import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, Check as Tick, ChevronLeft, Copy, Lock, RotateCcw } from 'lucide-react'
import { useStore } from 'zustand'
import type { Repo } from '../../model/repo'
import { isBuiltInCoach, type Coach } from '../../model/types'
import { COACH_LIMITS, MAX_OWN_COACHES } from '../../runtime/limits'
import { COACHES_HASH, coachHash, navigate } from '../../router'
import {
  Aside,
  Banner,
  Button,
  Card,
  Checklist,
  PageHeader,
  Segmented,
  Select,
  Tag,
  TextArea,
  Field,
  announce,
  focusSoon
} from '../../ui'
import { SaveError } from '../SaveError'
import { BUILT_IN } from './coaches'
import { Reading } from './CoachesScreen'
import * as T from './copy'
import {
  TEMPLATES,
  coachFrom,
  coachWords,
  draftOf,
  isScheduled,
  nextRun,
  problemsOf,
  resetOf,
  whenWords,
  type Draft,
  type FieldKey,
  type Template
} from './editor'
import { askedWords, briefingsFor, dateWords, ownCoaches, timeWords } from './list'
import { createCoachesPageStore, type CoachesPageState } from './pageStore'
import './coaches.css'

/** A time as the editor writes it: "9:00", 24-hour as the schedule is (design question 3). */
const timeOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

const Back = ({ coach }: { coach?: Coach }) => (
  <a className="coach-back" href={coach ? coachHash(coach.id) : COACHES_HASH}>
    <ChevronLeft size={16} aria-hidden />
    {coach ? coach.name : T.ALL_COACHES}
  </a>
)

/** The coach editor (#521, PRD v2.5 6.2 and 9.1): a coach's (`id`), or a new one from a template (`id` null). */
export function CoachEditorScreen({ repo, id }: { repo: Repo; id: string | null }) {
  const [store] = useState(() => createCoachesPageStore(repo))
  const s = useStore(store)
  const [start, setStart] = useState<Template | null>(null)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const coach = id ? s.coaches.find((c) => c.id === id) : undefined
  const body = !s.loaded ? (
    <Reading s={s} />
  ) : id && !coach ? (
    <PageHeader title={T.COACH_GONE} lede={T.COACH_GONE_BODY} />
  ) : coach || start ? (
    <Editor s={s} coach={coach} start={start} />
  ) : (
    <Picker used={ownCoaches(s.coaches).length} onStart={setStart} />
  )
  return (
    <main className="page coach-page coach-editor" data-coach={coach?.id}>
      <Back coach={coach} />
      {body}
    </main>
  )
}

const listed = (words: readonly string[]) => words.join(', ')

/** New coach: four US tech templates and Blank, as radio cards (one group: arrow keys move). */
function Picker({ used, onStart }: { used: number; onStart: (t: Template) => void }) {
  const [pick, setPick] = useState(TEMPLATES[0])
  const name = useId()
  const full = used >= MAX_OWN_COACHES
  const label = full
    ? T.START_TEMPLATE
    : pick.id === 'blank'
      ? T.START_BLANK
      : T.startFrom(T.TEMPLATE_TEXT[pick.id].name)
  return (
    <>
      <PageHeader title={T.NEW_COACH} lede={T.NEW_COACH_LEDE} />
      {full ? (
        <Banner>{T.OWN_FULL_HOW(MAX_OWN_COACHES)}</Banner>
      ) : (
        <p className="hint coach-hint">{T.ownUsed(used, MAX_OWN_COACHES)}</p>
      )}
      <fieldset className="template-picker">
        <legend className="sr-only">{T.START_FROM}</legend>
        {TEMPLATES.map((t) => (
          <label key={t.id} className="template-card">
            <input type="radio" name={name} checked={t === pick} disabled={full} onChange={() => setPick(t)} />
            <span className="template-card-title">{T.TEMPLATE_TEXT[t.id].name}</span>
            <span className="template-card-desc">{T.TEMPLATE_TEXT[t.id].purpose}</span>
            <span className="template-card-meta">
              {T.templateMeta(
                listed(t.draft.toolGroups.map((g) => T.GROUP_WORDS[g])),
                listed(t.draft.reads.map((r) => T.READ_WORDS[r]))
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="editor-bar">
        <Button variant="primary" size="lg" aria-disabled={full} onClick={() => !full && onStart(pick)}>
          {label}
        </Button>
        <a className="btn ghost lg" href={COACHES_HASH}>
          {T.CANCEL}
        </a>
      </div>
    </>
  )
}

/** A confirm in the page, not a browser dialog. Focus moves to the safe choice. */
function Confirm({
  lead,
  yes,
  no,
  onYes,
  onNo
}: {
  lead: string
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
}) {
  const id = useId()
  const safe = useRef<HTMLButtonElement>(null)
  useEffect(() => safe.current?.focus(), [])
  return (
    <div className="inline-confirm" role="group" aria-labelledby={id}>
      <p id={id} className="lead">
        {lead}
      </p>
      <div className="row-start">
        <Button variant="danger" onClick={onYes}>
          {yes}
        </Button>
        <Button variant="ghost" ref={safe} onClick={onNo}>
          {no}
        </Button>
      </div>
    </div>
  )
}

const FIELD_ID: Record<FieldKey, string> = {
  name: 'coach-name',
  purpose: 'coach-purpose',
  words: 'coach-words',
  charter: 'coach-charter',
  tools: 'coach-tools'
}
const FIELD_LABEL: Record<FieldKey, string> = {
  name: T.NAME,
  purpose: T.PURPOSE,
  words: T.VOICE,
  charter: T.CHARTER,
  tools: T.TOOLS_TITLE
}
const focusField = (k: FieldKey) =>
  focusSoon(() => document.querySelector<HTMLElement>(`#${FIELD_ID[k]}${k === 'tools' ? ' input' : ''}`))

function Editor({ s, coach, start }: { s: CoachesPageState; coach?: Coach; start: Template | null }) {
  const [d, setD] = useState<Draft>(() => (coach ? draftOf(coach) : start!.draft))
  const [tried, setTried] = useState(false)
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null)
  const resetBtn = useRef<HTMLButtonElement>(null)
  const deleteBtn = useRef<HTMLButtonElement>(null)
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const others = s.coaches.filter((c) => c.id !== coach?.id)
  const problems = tried ? problemsOf(d, others) : {}
  const err = (k: FieldKey) => {
    const p = problems[k]
    return p && T.PROBLEM[p][0]
  }
  const builtIn = coach && isBuiltInCoach(coach.id) ? coach.id : null
  const def = builtIn ? draftOf(BUILT_IN[builtIn]) : null
  // A built-in coach's field the person changed: the margin mark and Undo edit, back to how CareerOS ships it.
  const mark = (k: 'name' | 'purpose' | 'words' | 'charter') =>
    def && d[k] !== def[k] ? { modified: true, onRevert: () => set({ [k]: def[k] }) } : {}

  async function save() {
    setTried(true)
    if (Object.keys(problemsOf(d, others)).length > 0) {
      focusSoon(() => document.querySelector<HTMLElement>('.coach-error-summary'))
      return
    }
    const c = coachFrom(d, coach ?? null, new Date().toISOString())
    if (await s.save(c)) {
      announce(T.SAVED)
      navigate(coachHash(c.id))
    }
  }
  async function reset() {
    if (!coach) return
    const c = resetOf(coach, new Date().toISOString())
    setConfirm(null)
    if (await s.save(c)) {
      setD(draftOf(c))
      setTried(false)
      announce(T.RESET_DONE)
    }
    focusSoon(() => resetBtn.current)
  }
  async function remove() {
    if (coach && (await s.remove(coach.id))) navigate(COACHES_HASH)
  }

  const tpl = start && start.id !== 'blank' ? T.TEMPLATE_TEXT[start.id].name : null
  const shown = Object.entries(problems) as [FieldKey, keyof typeof T.PROBLEM][]
  return (
    <>
      {builtIn && coach ? (
        <div className="editor-head">
          <PageHeader
            title={
              <>
                {coach.name} <Tag>{T.BUILT_IN_TAG}</Tag>
              </>
            }
            lede={T.BUILT_IN_LEDE}
          />
          <Button size="lg" ref={resetBtn} aria-expanded={confirm === 'reset'} onClick={() => setConfirm('reset')}>
            <RotateCcw size={16} aria-hidden />
            {T.RESET}
          </Button>
        </div>
      ) : (
        <PageHeader
          title={coach ? coach.name : T.NEW_COACH}
          lede={coach ? T.savedOn(dateWords(coach.updatedAt)) : tpl && T.fromTemplate(tpl)}
        />
      )}
      {confirm === 'reset' && coach && (
        <Confirm
          lead={T.resetAsk(coach.name)}
          yes={T.RESET}
          no={T.KEEP_CHANGES}
          onYes={() => void reset()}
          onNo={() => {
            setConfirm(null)
            focusSoon(() => resetBtn.current)
          }}
        />
      )}
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      {shown.length > 0 && (
        <div className="banner error coach-error-summary" role="alert" tabIndex={-1}>
          <AlertCircle size={16} aria-hidden />
          <div>
            {T.fixCount(shown.length)}
            <ul>
              {shown.map(([k, p]) => (
                <li key={k}>
                  <a
                    href={`#${FIELD_ID[k]}`}
                    onClick={(e) => {
                      e.preventDefault()
                      focusField(k)
                    }}
                  >
                    {FIELD_LABEL[k]}: {T.PROBLEM[p][1]}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <Card title={T.ABOUT} titleAs="h2">
        <Field
          id={FIELD_ID.name}
          label={T.NAME}
          value={d.name}
          onChange={(name) => set({ name })}
          max={COACH_LIMITS.name}
          error={err('name')}
          hint={err('name') ? undefined : T.NAME_HINT}
          {...mark('name')}
        />
        <TextArea
          id={FIELD_ID.purpose}
          label={T.PURPOSE}
          value={d.purpose}
          onChange={(purpose) => set({ purpose })}
          max={COACH_LIMITS.purpose}
          minRows={2}
          error={err('purpose')}
          hint={err('purpose') ? undefined : T.PURPOSE_HINT}
          {...mark('purpose')}
        />
      </Card>
      <Card title={T.VOICE} titleAs="h2">
        <div className="stack-tight">
          <p className="coach-editor-label">{T.PRESET}</p>
          <Segmented
            label={T.PRESET}
            options={(Object.keys(T.PRESETS) as Draft['preset'][]).map((id) => ({ id, label: T.PRESETS[id] }))}
            value={d.preset}
            onChange={(preset) => set({ preset })}
          />
        </div>
        <p className="hint">{T.PRESET_HINTS[d.preset]}</p>
        <TextArea
          id={FIELD_ID.words}
          label={T.OWN_WORDS}
          value={d.words}
          onChange={(words) => set({ words })}
          max={COACH_LIMITS.voice}
          minRows={2}
          placeholder={T.OWN_WORDS_EG}
          error={err('words')}
          {...mark('words')}
        />
      </Card>
      <Card title={T.CHARTER} titleAs="h2">
        <p className="hint">{T.CHARTER_HINT}</p>
        <TextArea
          id={FIELD_ID.charter}
          label={T.CHARTER}
          value={d.charter}
          onChange={(charter) => set({ charter })}
          max={COACH_LIMITS.charter}
          minRows={8}
          error={err('charter')}
          hint={builtIn ? T.CHARTER_BUILT_IN : undefined}
          {...mark('charter')}
        />
        <Aside>{T.CHARTER_CANT}</Aside>
      </Card>
      <Card title={T.TOOLS_TITLE} titleAs="h2">
        <p className="hint">{T.TOOLS_HINT}</p>
        <Picks
          id={FIELD_ID.tools}
          label={T.TOOLS_TITLE}
          lines={T.GROUP_LINES}
          picked={d.toolGroups}
          onChange={(toolGroups) => set({ toolGroups })}
          error={err('tools')}
        />
      </Card>
      <Card title={T.READS_TITLE} titleAs="h2">
        <p className="hint">{T.READS_HINT}</p>
        <Picks label={T.READS_TITLE} lines={T.READ_LINES} picked={d.reads} onChange={(reads) => set({ reads })} />
        <p className="never-read">
          <Lock size={16} aria-hidden />
          {T.NEVER_READ}
        </p>
      </Card>
      <ScheduleCard d={d} set={set} coach={coach} last={coach && briefingsFor(coach, s.briefings, s.prefs).runs.last} />
      <div className="editor-bar">
        <Button variant="primary" size="lg" disabled={s.busy} onClick={() => void save()}>
          {T.SAVE}
        </Button>
        <a className="btn ghost lg" href={coach ? coachHash(coach.id) : COACHES_HASH}>
          {T.CANCEL}
        </a>
        {coach && !builtIn && (
          <Button
            variant="danger"
            size="lg"
            className="push"
            ref={deleteBtn}
            aria-expanded={confirm === 'delete'}
            onClick={() => setConfirm('delete')}
          >
            {T.DELETE}
          </Button>
        )}
      </div>
      {confirm === 'delete' && coach && (
        <Confirm
          lead={T.deleteAsk(coach.name, isScheduled(coach))}
          yes={T.DELETE}
          no={T.KEEP_COACH}
          onYes={() => void remove()}
          onNo={() => {
            setConfirm(null)
            focusSoon(() => deleteBtn.current)
          }}
        />
      )}
    </>
  )
}

/** Checkboxes with a line each, in two columns when there is room: the tool groups, or what a coach may read. */
function Picks<K extends string>({
  id,
  label,
  lines,
  picked,
  onChange,
  error
}: {
  id?: string
  label: string
  lines: Record<K, readonly [string, string]>
  picked: K[]
  onChange: (next: K[]) => void
  error?: string
}) {
  const keys = Object.keys(lines) as K[]
  return (
    // The card around it is the group, named by its title.
    <div id={id}>
      {error && (
        <div className="field-error">
          <AlertCircle size={14} aria-hidden />
          {error}
        </div>
      )}
      <div className="coach-groups">
        <Checklist
          label={label}
          items={keys.map((k) => ({ id: k, label: lines[k][0], meanwhile: lines[k][1], checked: picked.includes(k) }))}
          // Kept in the order the page lists them.
          onChange={(k, on) => onChange(keys.filter((x) => (x === k ? on : picked.includes(x))))}
        />
      </div>
    </div>
  )
}

/** The request to paste into a Claude chat, with Copy (PRD v2.5 9.1). Changing what it asks for draws a new one. */
function CopyRequest({
  lead,
  text,
  steps,
  waiting,
  after,
  afterCopy
}: {
  lead: string
  text: string
  steps: string[]
  waiting?: boolean
  /** Below the steps: always (`after`), or once the request is copied (`afterCopy`). */
  after?: ReactNode
  afterCopy?: ReactNode
}) {
  const [copied, setCopied] = useState<boolean | null>(false)
  async function copy() {
    try {
      if (!navigator.clipboard) throw new Error('no clipboard')
      await navigator.clipboard.writeText(text)
      setCopied(true)
      announce(T.COPIED)
    } catch {
      setCopied(null)
    }
  }
  return (
    <div className="copy-request" role="group" aria-label={T.REQUEST}>
      <p>{lead}</p>
      <div className="copy-request-box">
        <p className="copy-request-text">“{text}”</p>
        {copied ? (
          <Button onClick={() => void copy()}>
            <Tick size={16} aria-hidden />
            {T.COPIED}
          </Button>
        ) : (
          <Button variant="primary" onClick={() => void copy()}>
            <Copy size={16} aria-hidden />
            {T.COPY}
          </Button>
        )}
      </div>
      {copied === null && <p className="field-error">{T.NOT_COPIED}</p>}
      {copied && waiting && (
        <p className="hint" role="status">
          {T.WAITING}
        </p>
      )}
      <ol className="copy-request-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {after}
      {copied && afterCopy}
    </div>
  )
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

/**
 * Schedule (PRD v2.5 9.1). The app can't make a scheduled task: a schedule picked here is saved as asked for, and the
 * card gives the request to paste into a Claude chat. It says Scheduled only once Claude has written the task's id
 * back to the coach (#537). Until then a saved schedule runs when CareerOS opens (PRD v2.5 9.5, #539).
 */
function ScheduleCard({
  d,
  set,
  coach,
  last
}: {
  d: Draft
  set: (p: Partial<Draft>) => void
  coach?: Coach
  /** When its newest briefing came (#538). */
  last?: string
}) {
  const [stopping, setStopping] = useState(false)
  const [now] = useState(() => new Date())
  const name = coachWords(coach?.name ?? d.name)
  let body: ReactNode
  if (coach?.schedule && isScheduled(coach)) {
    const s = coach.schedule
    const next = nextRun(s, now)
    body = (
      <>
        <p className="schedule-state">
          <Tag tone="new">{T.SCHEDULED}</Tag> {askedWords(s)}
        </p>
        <ul className="schedule-lines">
          <li>{last ? T.lastOn(`${dateWords(last)}, ${timeOf(last)}`) : T.NO_BRIEFINGS_YET}</li>
          <li>{T.nextOn(`${dateWords(next.toISOString())}, ${timeWords(s.time)}`)}</li>
          <li>{T.CHANGE_SCHEDULE}</li>
        </ul>
        {stopping ? (
          <CopyRequest
            lead={T.STOP_LEAD}
            text={T.stopRequest(name)}
            steps={T.STOP_STEPS}
            after={
              <div className="row-start">
                <Button variant="ghost" onClick={() => setStopping(false)}>
                  {T.KEEP_SCHEDULE}
                </Button>
              </div>
            }
          />
        ) : (
          <div className="row-start">
            <Button onClick={() => setStopping(true)}>{T.STOP_SCHEDULE}</Button>
          </div>
        )}
      </>
    )
  } else {
    const was = coach ? draftOf(coach) : null
    const unsaved = !was || was.how !== d.how || was.day !== d.day || was.time !== d.time
    const when = whenWords(d.how, d.day, d.time)
    body = (
      <>
        <div className="stack-tight">
          <p className="coach-editor-label">{T.HOW_OFTEN}</p>
          <Segmented
            label={T.HOW_OFTEN}
            options={(['off', 'daily', 'weekly'] as const).map((id) => ({ id, label: T.HOW[id] }))}
            value={d.how}
            onChange={(how) => set({ how })}
          />
        </div>
        {d.how === 'off' ? (
          <p className="hint">{T.NOT_SCHEDULED}.</p>
        ) : (
          <>
            <div className="schedule-when">
              {d.how === 'weekly' && (
                <Select
                  label={T.DAY}
                  value={T.DAYS[d.day]}
                  options={DAY_ORDER.map((i) => T.DAYS[i])}
                  placeholder={null}
                  onChange={(v) => set({ day: T.DAYS.indexOf(v as (typeof T.DAYS)[number]) })}
                />
              )}
              <Select
                label={T.TIME}
                value={timeWords(d.time)}
                options={T.TIMES.map(timeWords)}
                placeholder={null}
                onChange={(v) => set({ time: v.padStart(5, '0') })}
              />
            </div>
            {coach?.schedule && !unsaved && (
              <>
                <p className="schedule-state">
                  <Tag>{T.RUNS_ON_OPEN}</Tag> {askedWords(coach.schedule)}
                </p>
                <ul className="schedule-lines">
                  <li>
                    {T.firstOpenAfter(
                      timeWords(coach.schedule.time),
                      coach.schedule.every === 'weekly' ? T.DAYS[coach.schedule.day] : null
                    )}
                  </li>
                  <li>{last ? T.lastOn(`${dateWords(last)}, ${timeOf(last)}`) : T.NO_BRIEFINGS_YET}</li>
                </ul>
              </>
            )}
            <CopyRequest
              key={when}
              lead={T.askLead(name, when)}
              text={T.scheduleRequest(name, when)}
              steps={unsaved ? [T.SAVE_FIRST, ...T.ASK_STEPS] : T.ASK_STEPS}
              waiting
              afterCopy={
                <div className="row-start">
                  <Button variant="ghost" onClick={() => set({ how: 'off' })}>
                    {T.KEEP_OFF}
                  </Button>
                </div>
              }
            />
          </>
        )}
      </>
    )
  }
  return (
    <Card title={T.SCHEDULE} titleAs="h2">
      <p className="hint">{T.SCHEDULE_INTRO}</p>
      {body}
    </Card>
  )
}
