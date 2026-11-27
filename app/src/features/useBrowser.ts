import { useEffect, useState } from 'react'
import type { Runtime } from '../runtime/types'

/** Whether the Claude app's browser can be used here: null until known. */
export function useBrowser(rt: Runtime): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    rt.browser.available().then(
      (b) => {
        if (alive) setOk(b)
      },
      () => {
        if (alive) setOk(false)
      }
    )
    return () => {
      alive = false
    }
  }, [rt])
  return ok
}
