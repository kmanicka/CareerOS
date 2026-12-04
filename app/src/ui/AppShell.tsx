import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Menu as MenuIcon } from 'lucide-react'
import { LayoutContext, RailPickContext, useMeasuredLayout } from './layout'
import './AppShell.css'

/**
 * The 2.0 frame: rail, main and canvas (docs/design/SYSTEM.md section 5). The layout follows the shell's own
 * width: wide (1200 and up) shows the canvas as a third column; medium (768 to 1199) overlays it with a scrim;
 * narrow (under 768) hides the rail in a drawer behind a menu button and shows the canvas as a full sheet.
 */
export function AppShell({
  rail,
  railLabel,
  menuLabel,
  header,
  brand,
  canvas,
  mainAs: Main = 'main',
  tabs,
  children
}: {
  rail: ReactNode
  /** The rail's accessible name, such as "Conversations and pages". */
  railLabel: string
  /** The menu button's accessible name on a narrow screen, such as "Open conversations". */
  menuLabel: string
  /** The main area's header (a conversation title, a switch). The menu button sits before it when narrow. */
  header?: ReactNode
  /** The app's name, shown after the menu button when narrow. */
  brand?: ReactNode
  /** A <Canvas> when the side panel is open; leave it out when closed. */
  canvas?: ReactNode
  /** The main area's element: main by default, div when the shell is shown inside another page. */
  mainAs?: 'main' | 'div'
  /** The phone's bottom bar (a <TabBar>), shown only at narrow width, under the main area. */
  tabs?: ReactNode
  children: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const layout = useMeasuredLayout(rootRef)
  const [railOpen, setRailOpen] = useState(false)
  const railId = useId()
  const narrow = layout === 'narrow'
  const drawer = narrow && railOpen

  const closeRail = (refocus = true) => {
    setRailOpen(false)
    if (refocus) menuRef.current?.focus()
  }

  useEffect(() => {
    if (!drawer) return
    railRef.current?.querySelector<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setRailOpen(false)
      menuRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawer])

  // Below 1200px the canvas is a modal over the page: everything behind it is inert, so neither Tab nor a
  // screen reader's virtual cursor can wander there.
  const overlay = !!canvas && layout !== 'wide'
  const cls = ['ui-shell', canvas ? 'has-canvas' : '', drawer ? 'rail-open' : ''].filter(Boolean).join(' ')
  return (
    <LayoutContext.Provider value={layout}>
      <div className={cls} data-layout={layout} ref={rootRef}>
        <aside
          id={railId}
          ref={railRef}
          className="ui-shell-rail"
          aria-label={railLabel}
          role={drawer ? 'dialog' : undefined}
          aria-modal={drawer || undefined}
          inert={(narrow && !railOpen) || overlay}
        >
          {/* Picking a page or conversation from the drawer closes it. */}
          <RailPickContext.Provider value={drawer ? () => setRailOpen(false) : null}>{rail}</RailPickContext.Provider>
        </aside>
        {drawer && <div className="ui-shell-scrim" onClick={() => closeRail()} />}
        <Main className="ui-shell-main" inert={overlay || drawer || undefined}>
          {(header || narrow) && (
            <div className="ui-shell-bar">
              {narrow && (
                <button
                  type="button"
                  ref={menuRef}
                  className="icon-btn ui-shell-menu"
                  aria-label={menuLabel}
                  aria-expanded={railOpen}
                  aria-controls={railId}
                  onClick={() => (railOpen ? closeRail(false) : setRailOpen(true))}
                >
                  <MenuIcon size={20} aria-hidden />
                </button>
              )}
              {narrow && brand && <span className="ui-shell-brand type-display">{brand}</span>}
              {header}
            </div>
          )}
          {children}
        </Main>
        {narrow && tabs && (
          <div className="ui-shell-tabs" inert={overlay || drawer || undefined}>
            {tabs}
          </div>
        )}
        {canvas}
      </div>
    </LayoutContext.Provider>
  )
}
