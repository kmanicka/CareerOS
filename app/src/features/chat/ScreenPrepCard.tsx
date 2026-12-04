import { useState } from 'react'
import { Copy } from 'lucide-react'
import { Aside, Button, Card, Row, Rows, announce } from '../../ui'
import type { Block, Message } from '../../model/types'
import type { MessageActions } from './actions'
import { Chip } from './Chip'
import {
  COPIED,
  COPY,
  OPEN,
  PREP_GENERAL,
  ASKS_WHY_LEAVE,
  LEAVE_HELP,
  PREP_KIND,
  PREP_NO_QUESTIONS,
  PREP_NOTE,
  PREP_QUESTIONS,
  PREP_YOURS,
  SELECTED,
  prepTitle
} from './copy'
import { prepLines } from './screenPrep'

// The Screen prep card (PRD v2.1 sections 6.5 and 7 "Recruiter screens", #338): the questions a first screen is likely
// to ask, with outlines that rest on the person's confirmed facts, and the deal-breaker lines filled by code from
// their answers, drawn live. With no Claude-written questions, the fixed general ones.

type Prep = Extract<(Block & { kind: 'card' })['card'], { type: 'screen-prep' }>

export function ScreenPrepCard({ msg, card, a }: { msg: Message; card: Prep; a: MessageActions }) {
  const [status, setStatus] = useState<string | null>(null)
  const t = a.targets.get(card.targetId)
  if (!t) return null
  const me = a.records.find((r) => r.kind === 'person' && r.prov.review === 'confirmed')
  const lines = prepLines(t, a.answers, a.direction, a.noticePeriod, me?.kind === 'person' ? me.location : undefined)
  // An outline sentence on a fact rejected or removed since is dropped, as in any message.
  const live = (facts: string[]) => facts.every((id) => a.byId.get(id) && a.byId.get(id)!.prov.review !== 'rejected')
  const questions = card.questions.length
    ? card.questions.map((q) => ({ ...q, outline: q.outline.filter((o) => live(o.facts)) }))
    : PREP_GENERAL.map((question) => ({ question, outline: [] }))
  const title = prepTitle(t.role, t.company)
  const text = [
    title,
    '',
    `${PREP_YOURS}:`,
    ...lines.map((l) => `- ${l.label}: ${l.text}`),
    '',
    `${PREP_QUESTIONS}:`,
    ...questions.flatMap((q) => [
      `- ${q.question}`,
      ...q.outline.map((o) => `  ${o.text}`),
      ...(ASKS_WHY_LEAVE.test(q.question) ? [`  ${LEAVE_HELP}`] : [])
    ])
  ].join('\n')
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('no clipboard')
      await navigator.clipboard.writeText(text)
      setStatus(COPIED)
      announce(COPIED)
    } catch {
      a.onOpenText(title, text)
      setStatus(SELECTED)
      announce(SELECTED)
    }
  }
  return (
    <Card
      kind={PREP_KIND}
      title={title}
      actions={
        <>
          <Button variant="primary" onClick={() => void copy()}>
            <Copy size={16} aria-hidden />
            {COPY}
          </Button>
          <Button onClick={() => a.onOpenText(title, text)}>{OPEN}</Button>
        </>
      }
    >
      <Rows label={PREP_YOURS}>
        {lines.map((l) => (
          <Row key={l.label} label={l.label} trailing={<span className="chat-meta">{l.from}</span>}>
            {l.text}
          </Row>
        ))}
      </Rows>
      <h4 className="chat-prep-head">{PREP_QUESTIONS}</h4>
      {!card.questions.length && <p className="chat-meta">{PREP_NO_QUESTIONS}</p>}
      <ol className="chat-prep-questions">
        {questions.map((q, i) => (
          <li key={i}>
            <strong>{q.question}</strong>
            {ASKS_WHY_LEAVE.test(q.question) && <p className="hint">{LEAVE_HELP}</p>}
            {q.outline.length > 0 && (
              <ul>
                {q.outline.map((o, j) => (
                  <li key={j}>
                    {o.text}{' '}
                    {o.facts.map((id) => (
                      <Chip key={id} id={id} a={a} />
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <Aside>{PREP_NOTE}</Aside>
      {status && (
        <p className="chat-meta" aria-hidden data-msg={msg.id}>
          {status}
        </p>
      )}
    </Card>
  )
}
