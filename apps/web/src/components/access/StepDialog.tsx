import {
  SheetBar,
  SheetBarAction,
  SheetDescription,
  SheetSteps,
} from '@capi/ui'
import type { SheetStepsProps } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { StepFrame, StepFrameBody } from '#/components/sheets'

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
  quietDescription = false,
  size = 'sm:max-w-xl',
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
  /** The description is for screen readers only (a window of tiles). */
  quietDescription?: boolean
  /** The dialog's width on a computer. */
  size?: string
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
          step
            ? `${label} · étape ${step[0]} sur ${step[1]}`
            : quietDescription
              ? undefined
              : description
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
      {quietDescription && (
        <SheetDescription className="sr-only">{description}</SheetDescription>
      )}
      <StepFrameBody>{children}</StepFrameBody>
      {action && (
        <div className="flex shrink-0 gap-2 px-4 py-3 group-data-keyboard-open/sheet:hidden">
          {action}
        </div>
      )}
    </div>
  )

  return (
    <StepFrame
      open={open}
      onOpenChange={onOpenChange}
      focus={() => headingRef.current?.focus()}
      focusOnPhone
      size={`max-h-[min(44rem,calc(100svh-2rem))] ${size}`}
    >
      {content}
    </StepFrame>
  )
}
