import { useState } from 'react'
import { Button, Card, TextArea, announce } from '../../ui'
import { MAX_PROMPT } from '../../model/types'
import {
  COPIED_NOW,
  COPY_PROMPT,
  IN_CHAT_LEAD,
  IN_CHAT_STEPS,
  NEXT_LABEL,
  NOT_COPIED,
  PROMPT_IS_COPIED,
  THE_PROMPT,
  TRY_AGAIN
} from './copy'

/**
 * Do this in Claude chat (#517): the ready prompt, which the person may edit, Copy the prompt, and where to paste it.
 * Drawn by code; nothing here is sent anywhere. Where the clipboard is blocked, it says so and the prompt stays
 * selectable in its box.
 */
export function ClaudeChatCard({ prompt }: { prompt: string }) {
  const [text, setText] = useState(prompt)
  const [copied, setCopied] = useState<boolean | null>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      announce(COPIED_NOW)
    } catch {
      setCopied(false)
      announce(NOT_COPIED)
    }
  }
  return (
    <Card
      kind={NEXT_LABEL.inChat}
      actions={
        <Button variant="primary" onClick={() => void copy()}>
          {copied ? PROMPT_IS_COPIED : copied === false ? TRY_AGAIN : COPY_PROMPT}
        </Button>
      }
    >
      <p>{IN_CHAT_LEAD}</p>
      <TextArea
        label={THE_PROMPT}
        value={text}
        max={MAX_PROMPT}
        onChange={(v) => {
          setText(v)
          setCopied(null)
        }}
      />
      {copied !== null && <p className="chat-meta">{copied ? COPIED_NOW : NOT_COPIED}</p>}
      <ol className="chat-steps">
        {IN_CHAT_STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </Card>
  )
}
