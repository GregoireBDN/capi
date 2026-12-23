'use client'

import * as React from 'react'

import { ConfirmDialog } from './confirm-dialog'
import { followTypedFields } from './typed-fields'

/** Gives the panel's element to the guard of the `Sheet` holding it. */
export const UnsavedPanelContext = React.createContext<
  ((panel: HTMLElement | null) => void) | null
>(null)

/**
 * Asks before a panel closes on something typed and not saved (#1308): a
 * swipe, a tap outside, Escape or its close button would lose it. The app
 * closing the panel itself (saved, deleted) is never asked.
 *
 * `unsaved`: what the caller knows of its form; left out, the panel's typed
 * fields are followed. `false` when the caller asks by itself.
 */
export function useUnsavedGuard({
  onOpenChange,
  unsaved,
}: {
  onOpenChange?: (open: boolean) => void
  unsaved?: boolean
}) {
  const [asking, setAsking] = React.useState(false)
  const typed = React.useRef<ReturnType<typeof followTypedFields> | null>(null)
  // A state, not a ref: Radix clears and sets its refs on every render.
  const [panel, setPanel] = React.useState<HTMLElement | null>(null)
  React.useEffect(() => {
    if (!panel) return
    const followed = followTypedFields(panel)
    typed.current = followed
    return () => {
      followed.stop()
      typed.current = null
      // Closed by the app meanwhile: nothing left to ask about.
      setAsking(false)
    }
  }, [panel])
  function requestChange(next: boolean) {
    if (!next && (unsaved ?? typed.current?.unsaved() ?? false))
      return setAsking(true)
    onOpenChange?.(next)
  }
  const question = (
    <ConfirmDialog
      open={asking}
      onOpenChange={setAsking}
      title={'Abandonner la saisie\u00a0?'}
      description=""
      confirmLabel="Abandonner"
      cancelLabel="Continuer"
      variant="danger"
      onConfirm={() => {
        setAsking(false)
        onOpenChange?.(false)
      }}
    />
  )
  return { requestChange, setPanel, question }
}
