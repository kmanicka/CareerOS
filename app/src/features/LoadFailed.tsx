import { Banner, Button } from '../ui'
import { LOAD_FAILED, TRY_AGAIN } from './messages'

/** Shown by a screen whose first read failed: the plain message and a way to try again. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="head-block row-start load-failed">
      <Banner tone="error">{LOAD_FAILED}</Banner>
      <Button onClick={onRetry}>{TRY_AGAIN}</Button>
    </div>
  )
}
