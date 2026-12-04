import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertCircle, FileText, Lock, Upload } from 'lucide-react'
import { useStore } from 'zustand'
import { spellingsOf } from '../../domain/contacts'
import type { Contact } from '../../model/types'
import type { Repo } from '../../model/repo'
import { MAX_CONTACTS } from '../../runtime/limits'
import { NETWORK_HASH, contactHash, navigate } from '../../router'
import { Banner, Button, Card, Check, PageHeader, StatusLine, Tag, focusSoon, useLayout } from '../../ui'
import { SaveError } from '../SaveError'
import { Back } from './ContactScreen'
import {
  ALREADY,
  CANCEL,
  CHOOSE_ANOTHER,
  CHOOSE_CSV,
  CHOOSE_FILE,
  COMPANY,
  COL_CONNECTED,
  COL_NAME,
  COL_PICK,
  COL_POSITION,
  CONNECTIONS_FILE,
  GET_STEPS,
  GET_THE_FILE,
  IMPORT,
  IMPORT_LEDE,
  IMPORT_REGION,
  IMPORT_TITLE,
  NEXT_SET,
  NONE_ADDED,
  NOT_KEPT,
  ONLY_SAVED,
  ON_DEVICE,
  ON_DEVICE_MORE,
  ON_DEVICE_SHORT,
  OR_DROP,
  PICK_SOME,
  PICK_TITLE,
  ROWS_CAPTION,
  SAVED_CAPTION,
  SEARCH_ROWS,
  SEARCH_ROWS_PLACEHOLDER,
  SEE_ALL,
  SET_LATER,
  STOP,
  added,
  hadLabel,
  importN,
  notAdded,
  openName,
  overLimit,
  pickLabel,
  pickLede,
  picked,
  readProblem,
  readingFile,
  roleAt,
  savedCount,
  showMore,
  showing
} from './copy'
import { atSavedJobs, isHad, monthYear, readConnections, searchRows, type Connection } from './linkedin'
import { networkStoreFor, type NetworkState } from './networkStore'
import { Reading } from './NetworkScreen'
import './network.css'

/** Rows shown at a time; Show more adds as many again. */
const PAGE = 50

type Step =
  | { at: 'choose'; problem?: string }
  | { at: 'reading'; file: string }
  | { at: 'pick'; rows: Connection[]; noCompany: number }
  | { at: 'done'; added: Contact[]; had: Connection[] }

const Local = ({ long }: { long?: boolean }) => (
  <p className="imp-local">
    <Lock size={16} aria-hidden />
    <span>
      {long ? (
        <>
          <b>{ON_DEVICE}</b> {ON_DEVICE_MORE}
        </>
      ) : (
        ON_DEVICE_SHORT
      )}
    </span>
  </p>
)

/**
 * Import LinkedIn connections (PRD v2.5 7.4, #528, docs/design/2.5/network-import.html states 3 to 8): the person's own
 * Connections.csv, read on this device, then a pick list with nothing picked, then what was added. Nothing in the file
 * is sent to Claude, the file is not kept, and its email addresses are never read.
 */
export function ImportScreen({ repo }: { repo: Repo }) {
  const s = useStore(networkStoreFor(repo))
  const [step, setStep] = useState<Step>({ at: 'choose' })
  const input = useRef<HTMLInputElement>(null)
  // Stop: a file read after it was stopped is let go.
  const reads = useRef(0)
  useEffect(() => {
    void s.load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function chosen(file: File | undefined) {
    if (!file) return
    const n = ++reads.current
    setStep({ at: 'reading', file: file.name })
    let r: ReturnType<typeof readConnections> | null = null
    try {
      r = readConnections(await file.text())
    } catch {
      /* said below */
    }
    if (n !== reads.current) return
    if (r?.ok) {
      setStep({ at: 'pick', rows: r.rows, noCompany: r.noCompany })
      focusSoon(() => document.querySelector<HTMLElement>('.imp-page h1'))
    } else setStep({ at: 'choose', problem: readProblem(r ? r.problem : 'unreadable', file.name) })
  }

  const fileInput = (
    <input
      ref={input}
      type="file"
      className="sr-only"
      tabIndex={-1}
      aria-label={CONNECTIONS_FILE}
      accept=".csv,text/csv"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        void chosen(f)
      }}
    />
  )

  let body
  if (!s.loaded) body = <Reading s={s} />
  else if (step.at === 'pick') body = <Pick s={s} rows={step.rows} noCompany={step.noCompany} onDone={setStep} />
  else if (step.at === 'done') body = <Done added={step.added} had={step.had} />
  else if (step.at === 'reading')
    body = (
      <>
        <PageHeader title={IMPORT_TITLE} />
        <StatusLine
          onStop={() => {
            reads.current++
            setStep({ at: 'choose' })
          }}
          stopLabel={STOP}
        >
          {readingFile(step.file)}
        </StatusLine>
        <Local />
      </>
    )
  else
    body = (
      <>
        <PageHeader title={IMPORT_TITLE} lede={IMPORT_LEDE} />
        <Local long />
        {step.problem && <Banner tone="error">{step.problem}</Banner>}
        <Card title={GET_THE_FILE} titleAs="h2">
          <ol className="imp-steps">
            {GET_STEPS.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </Card>
        <div
          className="imp-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void chosen(e.dataTransfer.files[0])
          }}
        >
          <FileText size={24} aria-hidden />
          <p className="imp-drop-title">{CHOOSE_CSV}</p>
          <p>{OR_DROP}</p>
          <Button variant="primary" size="lg" onClick={() => input.current?.click()}>
            <Upload size={16} aria-hidden />
            {step.problem ? CHOOSE_ANOTHER : CHOOSE_FILE}
          </Button>
        </div>
      </>
    )
  return (
    <main className="page network imp-page">
      <Back />
      {body}
      {fileInput}
    </main>
  )
}

/** The pick list: every connection in the file, none picked, with search, the saved-jobs filter and the bar. */
function Pick({
  s,
  rows,
  noCompany,
  onDone
}: {
  s: NetworkState
  rows: Connection[]
  noCompany: number
  onDone: (step: Step) => void
}) {
  const narrow = useLayout() === 'narrow'
  const [q, setQ] = useState('')
  const [onlySaved, setOnlySaved] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [pickedAt, setPicked] = useState<ReadonlySet<number>>(new Set())
  const searchId = useId()
  const why = useId()
  const spellings = useMemo(() => spellingsOf(s.records), [s.records])
  const had = useMemo(
    () => new Set(rows.filter((r) => isHad(r, s.contacts, spellings)).map((r) => r.at)),
    [rows, s.contacts, spellings]
  )
  const saved = useMemo(() => atSavedJobs(rows, s.targets, spellings), [rows, s.targets, spellings])
  const matching = searchRows(onlySaved ? saved.rows : rows, q)
  const page = matching.slice(0, shown)
  const n = [...pickedAt].filter((at) => !had.has(at)).length
  const over = s.contacts.length + n > MAX_CONTACTS
  const off = !n || over || s.busy
  const toggle = (at: number, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p)
      if (on) next.add(at)
      else next.delete(at)
      return next
    })
  const filter = (f: () => void) => {
    f()
    setShown(PAGE)
  }
  const caption = onlySaved ? SAVED_CAPTION : ROWS_CAPTION
  const box = (r: Connection) => (
    <input
      type="checkbox"
      checked={pickedAt.has(r.at) && !had.has(r.at)}
      disabled={had.has(r.at)}
      aria-label={had.has(r.at) ? hadLabel(r.name, r.company) : pickLabel(r.name, r.company)}
      onChange={(e) => toggle(r.at, e.target.checked)}
    />
  )
  const cls = (r: Connection) => (had.has(r.at) ? 'is-had' : pickedAt.has(r.at) ? 'is-picked' : undefined)
  const go = async () => {
    if (off) return
    const r = await s.importPeople(rows.filter((x) => pickedAt.has(x.at) && !had.has(x.at)))
    if (!r) return
    onDone({ at: 'done', ...r })
    focusSoon(() => document.getElementById('imp-done'))
  }
  return (
    <>
      <PageHeader title={PICK_TITLE} lede={pickLede(rows.length, noCompany)} />
      <Local />
      <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
      <div className="net-toolbar">
        <div className="field">
          <div className="label-row">
            <label htmlFor={searchId}>{SEARCH_ROWS}</label>
          </div>
          <input
            id={searchId}
            className="input"
            type="search"
            value={q}
            placeholder={SEARCH_ROWS_PLACEHOLDER}
            onChange={(e) => filter(() => setQ(e.target.value))}
          />
        </div>
        {s.targets.length > 0 && (
          <Check label={ONLY_SAVED} checked={onlySaved} onChange={(v) => filter(() => setOnlySaved(v))} />
        )}
      </div>
      {onlySaved && (
        <p className="net-count" role="status">
          {savedCount(saved.rows.length, rows.length, saved.companies)}
        </p>
      )}
      {page.length > 0 &&
        (narrow ? (
          <ul className="imp-list" aria-label={caption}>
            {page.map((r) => (
              <li key={r.at} className={cls(r)}>
                <label>
                  {box(r)}
                  <span>
                    <b>{r.name}</b>
                    <span className="net-sub">
                      {roleAt(r.position, r.company)} {had.has(r.at) && <Tag>{ALREADY}</Tag>}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <div className="jobs-table-wrap">
            <table className="jobs-table net">
              <caption className="sr-only">{caption}</caption>
              <thead>
                <tr>
                  <th scope="col" className="imp-pick-cell">
                    <span className="sr-only">{COL_PICK}</span>
                  </th>
                  <th scope="col">{COL_NAME}</th>
                  <th scope="col">{COMPANY}</th>
                  <th scope="col">{COL_POSITION}</th>
                  <th scope="col">{COL_CONNECTED}</th>
                </tr>
              </thead>
              <tbody>
                {page.map((r) => (
                  <tr key={r.at} className={cls(r)}>
                    <td className="imp-pick-cell">
                      <label className="imp-pick">{box(r)}</label>
                    </td>
                    <th scope="row">{r.name}</th>
                    <td>{r.company}</td>
                    <td>{r.position}</td>
                    <td>
                      {monthYear(r.connected)} {had.has(r.at) && <Tag>{ALREADY}</Tag>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      {matching.length > PAGE && (
        <div className="net-views net-sub">
          <span>{showing(page.length, matching.length)}</span>
          {page.length < matching.length && (
            <Button size="sm" onClick={() => setShown(shown + PAGE)}>
              {showMore(Math.min(PAGE, matching.length - page.length))}
            </Button>
          )}
        </div>
      )}
      <div className="imp-bar" role="region" aria-label={IMPORT_REGION}>
        <span className="imp-bar-count" role="status">
          {picked(n)}
        </span>
        {over ? (
          <span className="field-error" id={why}>
            <AlertCircle size={14} aria-hidden />
            {overLimit(s.contacts.length, n)}
          </span>
        ) : (
          <span className="net-sub" id={why}>
            {n ? SET_LATER : PICK_SOME}
          </span>
        )}
        <div className="ui-actions">
          <Button
            variant="primary"
            aria-disabled={off || undefined}
            aria-describedby={!n || over ? why : undefined}
            onClick={() => void go()}
          >
            {n && !over ? importN(n) : IMPORT}
          </Button>
          <Button variant="ghost" onClick={() => navigate(NETWORK_HASH)}>
            {CANCEL}
          </Button>
        </div>
      </div>
    </>
  )
}

/** What was added, each a link to the new contact's page, what wasn't and why, and the next step. */
function Done({ added: people, had }: { added: Contact[]; had: Connection[] }) {
  const first = people[0]
  return (
    <div className="ui-card" role="group" aria-labelledby="imp-done">
      <h1 id="imp-done" className="ui-card-title type-display" tabIndex={-1}>
        {people.length ? added(people.length) : NONE_ADDED}
      </h1>
      {people.length > 0 && (
        <ul className="net-plain">
          {people.map((c) => (
            <li key={c.id}>
              <a href={contactHash(c.id)}>{c.name}</a>
              <span className="net-sub">{roleAt(c.role, c.company)}</span>
            </li>
          ))}
        </ul>
      )}
      {had.length > 0 && <p className="net-sub">{notAdded(had.map((r) => r.name))}</p>}
      {people.length > 0 && <p>{NEXT_SET}</p>}
      <p className="ui-card-reassure">{NOT_KEPT}</p>
      <div className="ui-actions">
        {first && (
          <a className="btn primary" href={contactHash(first.id)}>
            {openName(first.name)}
          </a>
        )}
        <a className="btn" href={NETWORK_HASH}>
          {SEE_ALL}
        </a>
      </div>
    </div>
  )
}
