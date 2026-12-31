import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { FEEDBACK_TAB } from '@capi/shared/feedback-tab'
import { cn } from '@capi/ui'
import type { UserDto } from '#/api'
import { prefersReducedMotion } from '#/lib/reduced-motion'
import { useHydrated } from '#/lib/use-hydrated'
import { FeedbackSheet } from './FeedbackSheet'
import { useFeedbackDrop } from './FeedbackDrop'
import { usePagePicture } from './use-page-picture'
import { useShownOnce } from './use-shown-once'
import { useTabSpring } from './use-tab-spring'

/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31): a drop
 * of blue on the right edge, over every page and every open panel, which
 * stretches into « Un retour » and says something about what is shown. For a
 * tester only; the API refuses anyone else.
 */
export function FeedbackTab({ user }: { user: Pick<UserDto, 'testerSince'> }) {
  // It hangs on the body, which the server does not draw.
  const hydrated = useHydrated()
  return hydrated && user.testerSince ? <TesterTab /> : null
}

function TesterTab() {
  const [open, setOpen] = useState(false)
  // One panel for each time it is opened, never the last one's strokes.
  const [turn, setTurn] = useState(0)
  const { picture, take } = usePagePicture()
  const { drawn, draw } = useFeedbackDrop()
  const { go, isOpen } = useTabSpring(draw)
  const opening = useRef(0)
  useShownOnce(go)
  useEffect(() => () => window.clearTimeout(opening.current), [])

  function tell() {
    window.clearTimeout(opening.current)
    // Seen stretched first, unless the mouse already did it.
    const wait =
      isOpen() || prefersReducedMotion() ? 0 : FEEDBACK_TAB.opensAfter
    go(1)
    opening.current = window.setTimeout(() => {
      void take()
      setTurn((last) => last + 1)
      setOpen(true)
      go(0)
    }, wait)
  }

  return (
    <>
      {createPortal(
        <div
          data-over-panels
          // Never hidden from a screen reader by the panel under it.
          aria-live="off"
          className={cn(
            'fixed right-[env(safe-area-inset-right)] z-[60] size-0 transition-[translate,visibility] duration-200 motion-reduce:transition-none print:hidden',
            open && 'invisible translate-x-10',
          )}
          // An open panel takes the pointer from the rest of the body.
          style={{ top: `${FEEDBACK_TAB.top * 100}%`, pointerEvents: 'auto' }}
        >
          {drawn}
          <button
            type="button"
            aria-label={FEEDBACK_TAB.name}
            // The field one is typing in keeps the focus, and gets it back.
            onMouseDown={(event) => event.preventDefault()}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') go(1)
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') go(0)
            }}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) go(1)
            }}
            onBlur={() => go(0)}
            onClick={tell}
            className="focus-visible:outline-ring absolute right-0 w-(--asleep) -translate-y-1/2 cursor-pointer rounded-l-2xl outline-offset-2 focus-visible:outline-3 hover:w-(--stretched)"
            style={
              {
                height: FEEDBACK_TAB.touch.height,
                '--asleep': `${FEEDBACK_TAB.touch.width}px`,
                '--stretched': `${FEEDBACK_TAB.touch.open}px`,
              } as CSSProperties
            }
          />
        </div>,
        document.body,
      )}
      <FeedbackSheet
        key={turn}
        open={open}
        onClose={() => setOpen(false)}
        picture={picture}
      />
    </>
  )
}
