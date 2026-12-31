import { useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { FEEDBACK_TAB } from '@capi/shared/feedback-tab'
import { cn } from '@capi/ui'
import type { UserDto } from '#/api'
import { prefersReducedMotion } from '#/lib/reduced-motion'
import { whatIsShown } from '#/lib/page-picture'
import { useHydrated } from '#/lib/use-hydrated'
import { useFeedbackDrop } from './FeedbackDrop'
import { FeedbackPage } from './FeedbackPage'
import { moveScreen } from './screen-to-picture'
import type { ThrownBy } from './screen-to-picture'
import { usePagePicture } from './use-page-picture'
import { useShownOnce } from './use-shown-once'
import { useTabPull } from './use-tab-pull'
import { useTabSpring } from './use-tab-spring'

const pause = (ms: number) =>
  new Promise<void>((done) => window.setTimeout(done, ms))

/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31): a drop
 * of blue on the right edge, over every page and every open panel, which
 * stretches into « Un retour » when touched or pulled, and says something about what is shown. For a
 * tester only; the API refuses anyone else.
 */
export function FeedbackTab({ user }: { user: Pick<UserDto, 'testerSince'> }) {
  // It hangs on the body, which the server does not draw.
  const hydrated = useHydrated()
  return hydrated && user.testerSince ? <TesterTab /> : null
}

/** The drawing is given up on by then: the page is shown without it. */
const LONGEST_DRAWING_MS = 4000

function TesterTab() {
  const [open, setOpen] = useState(false)
  // One page for each time it is opened, never the last one's strokes.
  const [turn, setTurn] = useState(0)
  const { picture, take, forget } = usePagePicture()
  const { drawn, draw } = useFeedbackDrop()
  const spring = useTabSpring(draw)
  const { go } = spring
  const busy = useRef(false)
  useShownOnce(go)

  /** From where the drop stands: it leaves with the screen. */
  async function tell() {
    const shown = whatIsShown()
    // The page moves first: drawing its picture takes the browser's time.
    const reveal = await moveScreen('screen', () => {
      forget()
      setTurn((last) => last + 1)
      setOpen(true)
      spring.hold(0)
    })
    busy.current = false
    await Promise.race([take(shown), pause(LONGEST_DRAWING_MS)])
    requestAnimationFrame(reveal)
  }
  async function stretchThenTell() {
    if (busy.current) return
    busy.current = true
    // Seen stretching first, unless the mouse already did it.
    const stretched = spring.at() > 0.9 || prefersReducedMotion()
    go(1)
    if (!stretched) await pause(FEEDBACK_TAB.opensAfter)
    await tell()
  }
  const { finger, isClick } = useTabPull(spring, {
    onTap: () => void stretchThenTell(),
    onPulled: () => {
      if (busy.current) return
      busy.current = true
      void tell()
    },
  })
  function close(by?: ThrownBy) {
    void moveScreen(
      'picture',
      () => {
        forget()
        setOpen(false)
      },
      by,
    )
  }

  return (
    <>
      {createPortal(
        <div
          data-over-panels
          // Never hidden from a screen reader by the panel under it.
          aria-live="off"
          className={cn(
            'fixed right-[env(safe-area-inset-right)] z-[60] size-0 print:hidden',
            open && 'invisible',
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
            onClick={(event) => {
              if (isClick(event.timeStamp)) void stretchThenTell()
            }}
            {...finger}
            className="focus-visible:outline-ring absolute right-0 w-(--asleep) -translate-y-1/2 cursor-pointer touch-none rounded-l-2xl outline-offset-2 focus-visible:outline-3 hover:w-(--stretched)"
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
      <FeedbackPage key={turn} open={open} onClose={close} picture={picture} />
    </>
  )
}
