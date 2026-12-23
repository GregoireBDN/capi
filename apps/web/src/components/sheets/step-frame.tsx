import {
  Dialog,
  DialogContent,
  Sheet,
  SheetContent,
  useIsMobile,
  useUnsavedGuard,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { ComponentProps, ReactNode, Ref } from 'react'
import { EDITOR_STEADY_HEIGHT } from './form-sheet'

/*
 * The frame of a stepped editor (#1237): one place for what six editors
 * each wrote. On a phone, a panel from the bottom, almost as tall as the
 * screen (`side="editor"`, #1212, #1308); on a computer, a centred dialog of steady height, so it never
 * jumps as the steps change. The bar (`SheetBar`), the body and any `<form>`
 * are the editor's children.
 */

/** Size of the dialog on a computer: a steady height and a width. */
const STEP_FRAME_SIZE = 'h-[min(40rem,calc(100svh-2rem))] sm:max-w-lg'

/** Handlers passed to the panel or the dialog, the same on both. */
type FrameHandlers = Pick<
  ComponentProps<typeof DialogContent>,
  'onKeyDown' | 'onPointerDownCapture'
>

export function StepFrame({
  open,
  onOpenChange,
  focus,
  focusOnPhone = false,
  steady = false,
  size = STEP_FRAME_SIZE,
  handlers,
  unsaved,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * What takes the focus when it opens (the step's heading, a field) on a
   * computer. On a phone the panel itself does (no keyboard coming up),
   * unless `focusOnPhone`.
   */
  focus?: () => void
  focusOnPhone?: boolean
  /**
   * On a phone, one height for every screen, those without steps too
   * (#1270); a computer's dialog always keeps its own.
   */
  steady?: boolean
  /** The default, or another height and width of the dialog. */
  size?: string
  handlers?: FrameHandlers
  /** Whether closing asks first (`Sheet`): by default, once one has typed. */
  unsaved?: boolean
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  const guard = useUnsavedGuard({ onOpenChange, unsaved })
  function onOpenAutoFocus(event: Event) {
    if (!focus) return
    event.preventDefault()
    focus()
  }
  return isMobile ? (
    <Sheet open={open} onOpenChange={onOpenChange} unsaved={unsaved}>
      <SheetContent
        side="editor"
        className={steady ? EDITOR_STEADY_HEIGHT : undefined}
        {...handlers}
        onOpenAutoFocus={focusOnPhone ? onOpenAutoFocus : undefined}
      >
        {children}
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={guard.requestChange}>
      <DialogContent
        ref={guard.setPanel}
        data-slot="step-frame-dialog"
        className={cn('flex flex-col gap-0 overflow-hidden p-0', size)}
        onKeyDown={handlers?.onKeyDown}
        onOpenAutoFocus={onOpenAutoFocus}
      >
        {children}
      </DialogContent>
      {guard.question}
    </Dialog>
  )
}

/**
 * The step's body, the only part that scrolls (`data-sheet-scroll`: room is
 * kept at its end while the phone's keyboard is open), led by the step's
 * question on a line of its own when there is one.
 */
export function StepFrameBody({
  title,
  headingRef,
  className,
  children,
}: {
  /** The step's question. */
  title?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
  className?: string
  children: ReactNode
}) {
  return (
    <div
      data-sheet-scroll=""
      className={cn(
        'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-4 pb-4',
        className,
      )}
    >
      {title !== undefined && (
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="pb-3 text-lg leading-snug font-semibold outline-none"
        >
          {title}
        </h3>
      )}
      {children}
    </div>
  )
}
