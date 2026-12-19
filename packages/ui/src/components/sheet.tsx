'use client'

import { Dialog as SheetPrimitive } from 'radix-ui'
import * as React from 'react'

import { useKeyboardInset } from './sheet-keyboard-inset'
import { cn } from '../lib/utils'
import { usePageLock } from './page-lock'
import { PanelBarContext, SheetGrabbedContext } from './panel-close'
import { SheetCornerClose, SheetGrabber } from './sheet-grabber'
import {
  SheetBar,
  SheetBarAction,
  SheetDescription,
  SheetTitle,
  type SheetBarActionProps,
  type SheetBarProps,
  type SheetDescriptionProps,
  type SheetTitleProps,
} from './sheet-bar'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * `screen`: the whole screen on a phone (#385), for editors with typed
 * fields. The keyboard covers its end and never moves it; its actions are in
 * its top bar (`SheetBar`).
 *
 * `center`: the same editor on a wider screen (#394), a modal in the middle
 * of the page rather than a panel beside it: its height follows its content
 * up to the window's, what is inside scrolls (a body marked
 * `data-sheet-scroll`, or the modal itself).
 */
type SheetSide = 'top' | 'right' | 'bottom' | 'left' | 'screen' | 'center'

type SheetProps = React.ComponentProps<typeof SheetPrimitive.Root>
type SheetTriggerProps = React.ComponentProps<typeof SheetPrimitive.Trigger>
type SheetCloseProps = React.ComponentProps<typeof SheetPrimitive.Close>
type SheetPortalProps = React.ComponentProps<typeof SheetPrimitive.Portal>
type SheetOverlayProps = React.ComponentProps<typeof SheetPrimitive.Overlay>
type SheetContentProps = React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: SheetSide
  showCloseButton?: boolean
}
type SheetHeaderProps = React.ComponentProps<'div'>
type SheetFooterProps = React.ComponentProps<'div'>

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Sheet
 * Root component for sheet (drawer/slide-over) functionality
 * Built on Radix UI Dialog - provides modal drawer from screen edges
 */
function Sheet({ ...props }: SheetProps) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

/**
 * Sheet Trigger
 * Button or element that opens the sheet on click
 */
function SheetTrigger({ ...props }: SheetTriggerProps) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

/**
 * Sheet Close
 * Programmatic close trigger for the sheet
 */
function SheetClose({ ...props }: SheetCloseProps) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

/**
 * Sheet Portal
 * Renders sheet content in a portal (outside normal DOM hierarchy)
 */
function SheetPortal({ ...props }: SheetPortalProps) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

/**
 * Sheet Overlay
 * Semi-transparent backdrop that covers the screen
 * Supports backdrop blur on compatible browsers
 */
function SheetOverlay({ className, ...props }: SheetOverlayProps) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        [
          // Positioning
          'fixed inset-0 z-50',

          // Styling: a light veil, the page faintly blurred (#509)
          'glass-overlay',

          // Transitions
          'duration-100 motion-reduce:duration-0',

          // Open Animations
          'data-open:animate-in',
          'data-open:fade-in-0',

          // Close Animations
          'data-closed:animate-out',
          'data-closed:fade-out-0',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Whether an event comes from a toast: its « Annuler » must work while a
 * sheet is open (an undo of something done in the sheet), without closing it.
 */
function fromToast(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('[data-sonner-toaster]') !== null
  )
}

/**
 * Sheet Content
 * The sheet panel that slides in from the specified side
 * Includes optional close button and smooth slide animations
 */
function SheetContent({
  className,
  children,
  side = 'right',
  showCloseButton = side !== 'screen',
  ref,
  onInteractOutside,
  onOpenAutoFocus,
  ...props
}: SheetContentProps) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null)
  const [hasBar, setHasBar] = React.useState(false)
  // A bottom sheet closes by its grabber, never a ✕ (#1165).
  const grabbed = side === 'bottom' && showCloseButton
  useKeyboardInset(
    node,
    side === 'bottom' ? 'sheet' : side === 'screen' ? 'screen' : null,
  )
  // `node` is null while the sheet is closed (its content unmounted).
  usePageLock(side === 'screen' && node !== null)
  const setRefs = React.useCallback(
    (element: HTMLDivElement | null) => {
      setNode(element)
      if (typeof ref === 'function') ref(element)
      else if (ref) ref.current = element
    },
    [ref],
  )

  return (
    <SheetPortal>
      {/* A full-screen editor hides the page entirely, even while iOS
          moves things around the keyboard. */}
      <SheetOverlay
        className={
          side === 'screen' ? 'bg-popover backdrop-blur-none' : undefined
        }
      />
      <SheetPrimitive.Content
        ref={setRefs}
        data-slot="sheet-content"
        data-side={side}
        data-grabbed={grabbed || undefined}
        className={cn(
          [
            // Positioning
            'group/sheet fixed z-50',

            // Layout
            'flex flex-col gap-4',

            // Styling: a frosted panel (#509): translucent, blurred, sheen
            // on top, a large soft shadow, no line. Nothing inside it blurs
            // again. The full-screen editor hides the page: opaque.
            'glass-panel text-popover-foreground',
            'data-[side=screen]:bg-popover data-[side=screen]:backdrop-blur-none data-[side=screen]:shadow-none',

            // Typography
            'text-sm',

            // Never pans sideways under the finger (a too-wide field must not
            // make the whole sheet scroll horizontally on iOS), and scrolling
            // its content never scrolls the page behind it.
            'overflow-x-hidden overscroll-contain',

            // Transitions
            'transition duration-200 ease-in-out',
            'motion-reduce:duration-0',

            // Side: Bottom
            'data-[side=bottom]:inset-x-0',
            'data-[side=bottom]:bottom-0',
            'data-[side=bottom]:h-auto',
            'data-[side=bottom]:rounded-t-sheet',
            // Clear of the home indicator and, in landscape, of the notch
            'data-[side=bottom]:pb-[env(safe-area-inset-bottom)]',
            'data-[side=bottom]:px-[env(safe-area-inset-left)]',
            // Above the on-screen keyboard (see useKeyboardInset)
            'data-[side=bottom]:bottom-(--keyboard-inset,0px)',
            // ...and its floating accessory bar on iOS: the home indicator is
            // under the keyboard then (see keyboardAccessoryAllowance).
            'data-[side=bottom]:data-keyboard-open:pb-(--keyboard-accessory,84px)',

            // Side: Screen (#385): the whole screen, the keyboard over its
            // end; while it is open, the visible area above it (see
            // useKeyboardInset).
            // Sized by top and height, never `bottom`: it follows the keyboard
            // smoothly, the dock riding up with it (#1228).
            'data-[side=screen]:inset-x-0 data-[side=screen]:top-(--viewport-top,0px) data-[side=screen]:h-(--viewport-height,100%)',
            'data-[side=screen]:data-keyboard-open:pb-0',
            'data-[side=screen]:transition-[top,height,padding-bottom,opacity,transform] data-[side=screen]:duration-300 data-[side=screen]:ease-[cubic-bezier(0.32,0.72,0,1)]',
            'data-[side=screen]:gap-0',
            'data-[side=screen]:pt-[env(safe-area-inset-top)]',
            'data-[side=screen]:pb-[env(safe-area-inset-bottom)]',
            'data-[side=screen]:pl-[env(safe-area-inset-left)]',
            'data-[side=screen]:pr-[env(safe-area-inset-right)]',
            // From the tap on a field until the keyboard is up, the end of
            // what scrolls (the sheet, or a body marked `data-sheet-scroll`)
            // gets room for a field to be brought up, unseen; then room for
            // the accessory bar floating over the visible area.
            'data-[side=screen]:data-keyboard-expected:not-data-keyboard-open:data-sheet-scroll:pb-[60svh]',
            'data-[side=screen]:data-keyboard-expected:not-data-keyboard-open:[&_[data-sheet-scroll]]:pb-[60svh]',
            'data-[side=screen]:data-keyboard-open:data-sheet-scroll:pb-[calc(var(--keyboard-accessory,0px)+var(--dock-room-typing,var(--pill-room-typing,1rem)))]',
            'data-[side=screen]:data-keyboard-open:[&_[data-sheet-scroll]]:pb-[calc(var(--keyboard-accessory,0px)+var(--dock-room-typing,var(--pill-room-typing,1rem)))]',

            // A stepped editor's bottom pill (`SheetStepNav`, #891): what
            // scrolls ends clear of it (and of a `SheetDock`, #1212).
            'has-[[data-slot=sheet-step-nav]]:not-data-keyboard-open:[&_[data-sheet-scroll]]:pb-[calc(var(--dock-room,96px)+env(safe-area-inset-bottom))]',
            'has-[[data-slot=sheet-step-nav]]:not-data-keyboard-open:data-sheet-scroll:pb-[calc(var(--dock-room,96px)+env(safe-area-inset-bottom))]',

            // Side: Center (#394): a modal in the middle of the page, built
            // like a dialog (`DialogContent`), as tall as its content up to
            // the window's; its own content scrolls.
            'data-[side=center]:top-1/2',
            'data-[side=center]:left-1/2',
            'data-[side=center]:-translate-x-1/2',
            'data-[side=center]:-translate-y-1/2',
            'data-[side=center]:w-[calc(100%-2rem)]',
            'data-[side=center]:sm:max-w-md',
            'data-[side=center]:max-h-[min(44rem,calc(100svh-2rem))]',
            'data-[side=center]:overflow-y-auto',
            'data-[side=center]:gap-0',
            'data-[side=center]:rounded-sheet',

            // Side: Left
            'data-[side=left]:inset-y-0',
            'data-[side=left]:left-0',
            'data-[side=left]:h-full',
            'data-[side=left]:w-3/4',
            'data-[side=left]:rounded-r-sheet',
            'data-[side=left]:sm:max-w-sm',
            // Scrolls when taller than the screen (phone in landscape)
            'data-[side=left]:overflow-y-auto',
            'data-[side=left]:pt-[env(safe-area-inset-top)]',
            'data-[side=left]:pb-[env(safe-area-inset-bottom)]',
            'data-[side=left]:pl-[env(safe-area-inset-left)]',

            // Side: Right
            'data-[side=right]:inset-y-0',
            'data-[side=right]:right-0',
            'data-[side=right]:h-full',
            'data-[side=right]:w-3/4',
            'data-[side=right]:rounded-l-sheet',
            'data-[side=right]:sm:max-w-sm',
            // Scrolls when taller than the screen (phone in landscape)
            'data-[side=right]:overflow-y-auto',
            'data-[side=right]:pt-[env(safe-area-inset-top)]',
            'data-[side=right]:pb-[env(safe-area-inset-bottom)]',
            'data-[side=right]:pr-[env(safe-area-inset-right)]',

            // Side: Top
            'data-[side=top]:inset-x-0',
            'data-[side=top]:top-0',
            'data-[side=top]:h-auto',
            'data-[side=top]:rounded-b-sheet',
            'data-[side=top]:pt-[env(safe-area-inset-top)]',

            // Open Animations
            'data-open:animate-in',
            'data-open:fade-in-0',
            'data-[side=bottom]:data-open:slide-in-from-bottom-10',
            // Slid down by the finger: already off screen (#1165).
            'data-dragged-out:animate-none',
            'data-[side=screen]:data-open:slide-in-from-bottom-10',
            'data-[side=center]:data-open:zoom-in-95',
            'data-[side=left]:data-open:slide-in-from-left-10',
            'data-[side=right]:data-open:slide-in-from-right-10',
            'data-[side=top]:data-open:slide-in-from-top-10',

            // Close Animations
            'data-closed:animate-out',
            'data-closed:fade-out-0',
            'data-[side=bottom]:data-closed:slide-out-to-bottom-10',
            'data-[side=screen]:data-closed:slide-out-to-bottom-10',
            'data-[side=center]:data-closed:zoom-out-95',
            'data-[side=left]:data-closed:slide-out-to-left-10',
            'data-[side=right]:data-closed:slide-out-to-right-10',
            'data-[side=top]:data-closed:slide-out-to-top-10',
          ].join(' '),
          className,
        )}
        {...props}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event)
          // A full-screen editor opens without the keyboard: the panel
          // itself takes the focus, not its first field (#385).
          if (side === 'screen' && !event.defaultPrevented) {
            event.preventDefault()
            node?.focus({ preventScroll: true })
          }
        }}
        onInteractOutside={(event) => {
          if (fromToast(event.target)) event.preventDefault()
          onInteractOutside?.(event)
        }}
      >
        <PanelBarContext.Provider value={setHasBar}>
          <SheetGrabbedContext.Provider value={grabbed}>
            {children}
          </SheetGrabbedContext.Provider>
        </PanelBarContext.Provider>
        {grabbed && <SheetGrabber />}
        {showCloseButton && !hasBar && !grabbed && <SheetCornerClose />}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

/**
 * Sheet Header
 * Container for sheet title and description with consistent spacing
 */
function SheetHeader({ className, ...props }: SheetHeaderProps) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        [
          // Layout
          'flex flex-col gap-0.5',

          // Spacing; under a bottom sheet's grabber, 18px of air (#1165)
          'p-4 group-data-grabbed/sheet:pt-[33px]',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sheet Footer
 * Container for sheet actions (buttons, etc.)
 * Automatically positioned at bottom with margin-top auto
 */
function SheetFooter({ className, ...props }: SheetFooterProps) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        [
          // Layout
          'mt-auto flex flex-col gap-2',

          // Spacing
          'p-4',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  type SheetBarActionProps,
  type SheetBarProps,
  type SheetCloseProps,
  type SheetContentProps,
  type SheetDescriptionProps,
  type SheetFooterProps,
  type SheetHeaderProps,
  type SheetOverlayProps,
  type SheetPortalProps,
  type SheetProps,
  type SheetSide,
  type SheetTitleProps,
  type SheetTriggerProps,
}
