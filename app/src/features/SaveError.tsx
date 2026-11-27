import { Banner, Button } from '../ui'
import { DISMISS } from './messages'

/** Shown by a screen whose last save failed: the message from its store and a way to dismiss it. */
export function SaveError({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  if (!message) return null
  return (
    <div className="head-block row-start">
      <Banner tone="error">{message}</Banner>
      <Button variant="ghost" onClick={onDismiss}>
        {DISMISS}
      </Button>
    </div>
  )
}
