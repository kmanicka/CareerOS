import { useEffect, useRef, useState } from 'react'
import { Button, Field, Select, TextArea } from '../../ui'
import { KIND_LABEL } from '../../domain/labels'
import { FIELDS, dateOk, isComplete, type Kind, type Values } from './recordFields'
import { CANCEL, DATE_BAD, DATE_BAD_END, DATE_HINT, KIND, NOT_TIED, POSITION, SAVE } from './copy'

export interface PositionChoice {
  id: string
  label: string
}

/** A form for one record. With `kind` it edits that kind; with `kinds` the person picks one first. */
export function RecordEditor({
  kind: fixed,
  kinds = [],
  initial = {},
  positions,
  onSave,
  onCancel
}: {
  kind?: Kind
  kinds?: Kind[]
  initial?: Values
  positions: PositionChoice[]
  onSave: (kind: Kind, values: Values) => void | Promise<unknown>
  onCancel: () => void
}) {
  const [picked, setPicked] = useState<Kind>(fixed ?? kinds[0] ?? 'position')
  const [values, setValues] = useState<Values>(initial)
  const kind = fixed ?? picked
  const set = (k: string) => (v: string) => setValues((cur) => ({ ...cur, [k]: v }))
  const complete = isComplete(kind, values)
  const chosen = positions.find((p) => p.id === values.positionId)?.label ?? ''
  // When the form opens, focus moves into it, so a keyboard user carries on from here.
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [])

  return (
    <form
      ref={form}
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (complete) onSave(kind, values)
      }}
    >
      {!fixed && (
        <Select
          label={KIND}
          value={KIND_LABEL[kind]}
          options={kinds.map((k) => KIND_LABEL[k])}
          onChange={(label) => {
            setPicked(kinds.find((k) => KIND_LABEL[k] === label) ?? kind)
            setValues({})
          }}
        />
      )}
      <div className="grid">
        {FIELDS[kind].map((f) => {
          const bad = !dateOk(f, values[f.key] ?? '')
          const hint = f.date ? (bad ? (f.date === 'end' ? DATE_BAD_END : DATE_BAD) : DATE_HINT) : undefined
          return f.long ? (
            <TextArea
              key={`${kind}-${f.key}`}
              className="span2"
              label={f.label}
              value={values[f.key] ?? ''}
              onChange={set(f.key)}
            />
          ) : (
            <Field
              key={`${kind}-${f.key}`}
              label={f.label}
              value={values[f.key] ?? ''}
              onChange={set(f.key)}
              hint={hint}
            />
          )
        })}
        {kind === 'achievement' && positions.length > 0 && (
          <Select
            className="span2"
            label={POSITION}
            placeholder={NOT_TIED}
            value={chosen}
            options={positions.map((p) => p.label)}
            onChange={(label) => set('positionId')(positions.find((p) => p.label === label)?.id ?? '')}
          />
        )}
      </div>
      <div className="row-end">
        <Button variant="ghost" onClick={onCancel}>
          {CANCEL}
        </Button>
        <Button variant="primary" type="submit" disabled={!complete}>
          {SAVE}
        </Button>
      </div>
    </form>
  )
}
