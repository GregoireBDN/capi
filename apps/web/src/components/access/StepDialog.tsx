import {
  Dialog,
  DialogContent,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  SheetSteps,
  useIsMobile,
} from '@capi/ui'
import type { SheetStepsProps } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

/**
 * The frame of a stepped flow (#329, like « Ajouter » on Crypto): a bottom
 * sheet on phones, a dialog elsewhere; « Retour » and « Étape n sur m » on
 * top, the question on its own line, the body scrolling, an optional action
 * at the end.
 */
export function StepDialog({
  open,
  onOpenChange,
  label,
  description,
  title,
  step,
  onBack,
  steps,
  next,
  action,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Accessible name of the dialog. */
  label: string
  description: string
  /** The screen's question. */
  title: string
  /** `[n, of]`, or nothing on a screen outside the count. */
  step?: [number, number]
  onBack?: () => void
  /** On a phone, the steps as icons (`SheetSteps`) in place of « Étape n sur m ». */
  steps?: SheetStepsProps
  /** The bar's › to the next step (a choice already made). */
  next?: { disabled?: boolean; onSelect: () => void }
  action?: ReactNode
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Each screen starts at its question, for screen readers and keyboards.
  useEffect(() => {
    if (open) headingRef.current?.focus()
  }, [open, title])

  const content = (
    <div className="flex min-h-0 flex-1 flex-col">
      <SheetBar
        titleRef={headingRef}
        title={title}
        description={
          step ? `${label} · étape ${step[0]} sur ${step[1]}` : description
        }
        steps={steps ? <SheetSteps {...steps} /> : undefined}
        action={
          next && (
            <SheetBarAction
              label="Suivant"
              icon={<ChevronRightIcon aria-hidden strokeWidth={2.6} />}
              disabled={next.disabled}
              onClick={next.onSelect}
            />
          )
        }
        onBack={onBack}
      />
      <div
        data-sheet-scroll=""
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-4"
      >
        {children}
      </div>
      {action && (
        <div className="flex shrink-0 gap-2 px-4 py-3 group-data-keyboard-open/sheet:hidden">
          {action}
        </div>
      )}
    </div>
  )

  return isMobile ? (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="screen"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          headingRef.current?.focus()
        }}
      >
        {content}
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[min(44rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          headingRef.current?.focus()
        }}
      >
        {content}
      </DialogContent>
    </Dialog>
  )
}
