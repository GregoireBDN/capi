'use client'

import { Portal } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/** Room the dock's tools take above the pill: a 56px field or key. */
const DOCK_ROOM = '156px'
/**
 * While typing, the tools and the pill, above the keyboard: added to the
 * accessory allowance, of which the pill's padding keeps all but 42px
 * (sheet-step-nav.tsx), so the list ends right above the field (#1231: it
 * kept 50px more, one line of results fewer).
 */
const DOCK_ROOM_TYPING = '100px'

/**
 * Sheet Dock
 * A step's own tools (a search) in the bottom dock of a phone's
 * stepped editor, above its pill (#1212, the owner's « A · Dock en bas »):
 * under the thumb, and above the keyboard while one types in them. Where
 * there is no dock (a modal on a computer), they stay where they are
 * written.
 */
function SheetDock({ className, children }: React.ComponentProps<'div'>) {
  const [anchor, setAnchor] = React.useState<HTMLSpanElement | null>(null)
  const [slot, setSlot] = React.useState<HTMLElement | null>(null)
  React.useLayoutEffect(() => {
    const panel = anchor?.closest<HTMLElement>('[data-slot=sheet-content]')
    if (!panel) return
    // The pill is portalled into the panel after the steps mount.
    const find = () =>
      setSlot(panel.querySelector<HTMLElement>('[data-slot=sheet-dock]'))
    find()
    const changes = new MutationObserver(find)
    changes.observe(panel, { childList: true })
    return () => changes.disconnect()
  }, [anchor])
  React.useLayoutEffect(() => {
    const panel = slot?.closest<HTMLElement>('[data-slot=sheet-content]')
    if (!panel) return
    // What scrolls ends clear of the taller dock (sheet.tsx).
    panel.style.setProperty('--dock-room', DOCK_ROOM)
    panel.style.setProperty('--dock-room-typing', DOCK_ROOM_TYPING)
    // Lists may fill from the bottom, above the dock (`data-docked`).
    panel.dataset['docked'] = ''
    return () => {
      delete panel.dataset['docked']
      panel.style.removeProperty('--dock-room')
      panel.style.removeProperty('--dock-room-typing')
    }
  }, [slot])
  return (
    <>
      <span ref={setAnchor} hidden />
      {slot ? (
        <Portal.Root container={slot} asChild>
          <div
            data-slot="sheet-dock-tools"
            className={cn(
              // As tall as the pill and full, a key or a white field: no
              // frame around it (the owner, 2026-12-31, #1834).
              '[&_input]:h-[56px] [&_input]:rounded-full [&_input]:[--control-fill:var(--card)] [&_input]:[--field-shadow:var(--glass-shadow-lg)]',
              className,
            )}
          >
            {children}
          </div>
        </Portal.Root>
      ) : (
        children
      )}
    </>
  )
}

export { SheetDock }
