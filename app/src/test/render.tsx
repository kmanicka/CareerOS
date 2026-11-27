// Renders a screen over a runtime and its repo. Only tests import this file.
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { ToastHost } from '../ui'
import type { Repo } from '../model/repo'
import type { LocalRuntime } from '../runtime/local'

export interface Store {
  rt: LocalRuntime
  repo: Repo
}

/**
 * Render `ui` over the store, and return the store with the render result. A screen reads the store
 * when it opens, so a test that saves data afterwards calls `remount()` to open it again.
 */
export function renderWithStore<S extends Store>(
  store: S,
  ui: (s: S) => ReactElement
): S & RenderResult & { remount: () => void } {
  // The toast host is in the app frame; screens show Undo and other messages through it.
  const withHost = (s: S) => (
    <>
      {ui(s)}
      <ToastHost />
    </>
  )
  let view = render(withHost(store))
  const remount = () => {
    view.unmount()
    view = render(withHost(store))
  }
  return Object.assign({}, store, view, { remount })
}
