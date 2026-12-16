'use client'

import { XIcon } from 'lucide-react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import * as React from 'react'

import { Button } from './button'
import { cn } from '../lib/utils'
import { PANEL_CLOSE, PANEL_CLOSE_CORNER } from './panel-close'
import {
  closesOnRelease,
  currentOffset,
  DRAG_SLOP_PX,
  dragOffset,
  SHEET_SPRING,
} from './sheet-drag'

/**
 * Where a finger can take a bottom sheet: its grabber, its bar and its
 * header (#1165). The content below scrolls as usual.
 */
const DRAG_ZONE =
  '[data-slot=sheet-grabber],[data-slot=sheet-bar],[data-slot=sheet-header]'

/** A control inside the zone stays a control: no drag starts on it. */
const CONTROL =
  'button:not([data-slot=sheet-grabber]),a,input,select,textarea,[role=switch]'

type Drag = {
  pointer: number
  start: number
  lastY: number
  lastT: number
  velocity: number
  moved: boolean
}

/** Draws the sheet at a vertical offset, the veil behind fading with it. */
function sheetMover(sheet: HTMLElement) {
  const before = sheet.previousElementSibling
  const overlay =
    before instanceof HTMLElement && before.dataset.slot === 'sheet-overlay'
      ? before
      : null
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const mover = {
    offset: 0,
    still,
    place(y: number, animate: boolean) {
      mover.offset = y
      const transition = animate && !still ? SHEET_SPRING : 'none'
      sheet.style.transition = `transform ${transition}`
      sheet.style.transform = y === 0 ? '' : `translate3d(0, ${y}px, 0)`
      if (!overlay) return
      overlay.style.transition = `opacity ${transition}`
      const faded = 1 - Math.max(0, y) / Math.max(1, sheet.offsetHeight)
      overlay.style.opacity = y > 0 ? String(faded) : ''
    },
    rest() {
      sheet.style.transition = ''
      if (overlay) overlay.style.transition = ''
    },
  }
  return mover
}

type Mover = ReturnType<typeof sheetMover>

/**
 * Slides the sheet out, then closes it through the grabber (Radix `Close`,
 * so `onOpenChange` runs as for a tap). A sheet its owner keeps open comes
 * back.
 */
function slideOut(sheet: HTMLElement, grabber: HTMLElement, mover: Mover) {
  mover.place(sheet.offsetHeight + 24, true)
  const done = () => {
    // Off screen already: no exit animation from where it was.
    sheet.toggleAttribute('data-dragged-out', true)
    grabber.click()
    requestAnimationFrame(() => {
      if (!sheet.isConnected || sheet.dataset.state !== 'open') return
      sheet.toggleAttribute('data-dragged-out', false)
      mover.place(0, true)
    })
  }
  if (mover.still) done()
  else window.setTimeout(done, 260)
}

/** Whether a pointer down starts a drag: in the zone, not on a control. */
function startsDrag(event: PointerEvent): boolean {
  if (event.pointerType === 'mouse' && event.button !== 0) return false
  const target = event.target
  if (!(target instanceof Element) || !target.closest(DRAG_ZONE)) return false
  return !target.closest(CONTROL)
}

/** The pointer handlers of the drag, on the sheet. */
function dragHandlers(sheet: HTMLElement, grabber: HTMLElement) {
  const mover = sheetMover(sheet)
  let drag: Drag | null = null
  const down = (event: PointerEvent) => {
    if (!startsDrag(event)) return
    // Caught mid-spring: from where it is drawn now.
    const now = currentOffset(getComputedStyle(sheet).transform)
    mover.place(now, false)
    drag = {
      pointer: event.pointerId,
      start: event.clientY - now,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      moved: now !== 0,
    }
  }
  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer) return
    const delta = event.clientY - drag.start
    if (!drag.moved && Math.abs(delta) < DRAG_SLOP_PX) return
    if (!drag.moved) {
      drag.moved = true
      // Held by the sheet: the click that follows is no tap on the grabber.
      sheet.setPointerCapture?.(event.pointerId)
    }
    const elapsed = event.timeStamp - drag.lastT
    if (elapsed > 0) {
      drag.velocity = (event.clientY - drag.lastY) / elapsed
      drag.lastY = event.clientY
      drag.lastT = event.timeStamp
    }
    mover.place(dragOffset(delta), false)
  }
  const up = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer) return
    const { moved, velocity, lastT } = drag
    drag = null
    if (!moved) return mover.rest()
    // A finger held still before letting go is no flick.
    const fresh = event.timeStamp - lastT < 80 ? velocity : 0
    const height = sheet.offsetHeight
    if (closesOnRelease({ offset: mover.offset, height, velocity: fresh })) {
      slideOut(sheet, grabber, mover)
    } else {
      mover.place(0, true)
    }
  }
  return { down, move, up }
}

/**
 * The sheet follows the finger 1:1 from its grabber, bar or header; let go
 * past 30 % of its height (or flicked down) it slides out and closes, else
 * it springs back. A new touch catches it mid-spring.
 */
function useDragToClose(grabber: HTMLButtonElement | null) {
  React.useEffect(() => {
    const sheet = grabber?.closest<HTMLElement>('[data-slot=sheet-content]')
    if (!grabber || !sheet) return
    const { down, move, up } = dragHandlers(sheet, grabber)
    sheet.addEventListener('pointerdown', down)
    sheet.addEventListener('pointermove', move)
    sheet.addEventListener('pointerup', up)
    sheet.addEventListener('pointercancel', up)
    return () => {
      sheet.removeEventListener('pointerdown', down)
      sheet.removeEventListener('pointermove', move)
      sheet.removeEventListener('pointerup', up)
      sheet.removeEventListener('pointercancel', up)
    }
  }, [grabber])
}

/**
 * Sheet Grabber
 * The handle at the top of a bottom sheet (#1165, the owner's « encoche »):
 * a short pill, centred, in place of the ✕. Sliding the sheet down closes
 * it; the handle is also the sheet's « Fermer » button (a tap, the keyboard,
 * screen readers).
 */
function SheetGrabber({ label = 'Fermer' }: { label?: string }) {
  const [grabber, setGrabber] = React.useState<HTMLButtonElement | null>(null)
  useDragToClose(grabber)
  return (
    <SheetPrimitive.Close asChild>
      <button
        ref={setGrabber}
        type="button"
        data-slot="sheet-grabber"
        aria-label={label}
        className={cn(
          // Over the top of the sheet, out of its flow: the bar or header
          // under it keeps its room (`pt-[33px]`).
          'absolute inset-x-0 top-0 z-20 mx-auto flex h-[30px] w-[96px] justify-center pt-[10px]',
          'cursor-grab touch-none outline-none select-none active:cursor-grabbing',
          'touch-hitbox',
          'focus-visible:[&>span]:ring-ring/50 focus-visible:[&>span]:ring-[3px]',
        )}
      >
        <span
          aria-hidden
          className="bg-foreground/25 h-[5px] w-[40px] rounded-full"
        />
      </button>
    </SheetPrimitive.Close>
  )
}

/** The corner ✕ of a panel with no `SheetBar` and no grabber. */
function SheetCornerClose() {
  return (
    <SheetPrimitive.Close data-slot="sheet-close" asChild>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        aria-label="Fermer"
        className={cn(
          PANEL_CLOSE,
          PANEL_CLOSE_CORNER,
          // A panel with a `SheetBar` has its ✕ there (#385).
          '[[data-slot=sheet-content]:has([data-slot=sheet-bar])_&]:hidden',
          // Stay clear of the notch / status bar on edge-to-edge sides
          'group-data-[side=left]/sheet:top-[calc(--spacing(2)+env(safe-area-inset-top))]',
          'group-data-[side=right]/sheet:top-[calc(--spacing(2)+env(safe-area-inset-top))]',
          'group-data-[side=right]/sheet:right-[calc(--spacing(3)+env(safe-area-inset-right))]',
        )}
      >
        <XIcon aria-hidden />
      </Button>
    </SheetPrimitive.Close>
  )
}

export { SheetCornerClose, SheetGrabber }
