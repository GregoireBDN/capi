import { SheetBar, SheetBarAction, SheetSteps } from '@capi/ui'
import { ChevronRightIcon, CompassIcon, ListChecksIcon } from 'lucide-react'
import type { FormEvent, ReactNode, RefObject } from 'react'
import { StepFrame, StepFrameBody } from '#/components/sheets'

/** The step's button: a word, or the bar's › once a choice is made. */
export interface StepAction {
  label: ReactNode
  loading?: boolean
  disabled?: boolean
}

/** One step of the bar. */
export interface FlowStep {
  label: string
  icon: ReactNode
  disabled?: boolean
}

/** The first step: where the cryptos come from. */
export const ORIGIN_STEP: FlowStep = {
  label: 'Origine',
  icon: <CompassIcon aria-hidden />,
}

/** The last step: the summary. */
export const CHECK_STEP: FlowStep = {
  label: 'Vérifier',
  icon: <ListChecksIcon aria-hidden />,
}

/**
 * « Changer de source » (#1282), a sheet on a phone and a dialog beside the
 * page: the bar (name, steps, back and the step's button), then the step's
 * question and body.
 */
export function CryptoStepsFrame({
  open,
  onOpenChange,
  headingRef,
  name,
  title,
  heading,
  body,
  action,
  onSubmit,
  steps,
  step,
  onSelect,
  onBack,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  headingRef: RefObject<HTMLHeadingElement | null>
  /** The flow's name, in the bar. */
  name: string
  /** The step's question. */
  title: string
  /** The question drawn another way than its plain words. */
  heading?: ReactNode
  body: ReactNode
  action: StepAction | null
  onSubmit: () => void
  steps: readonly FlowStep[]
  /** The current step, from 1. */
  step: number
  onSelect: (step: number) => void
  onBack?: () => void
}) {
  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }
  const word = typeof action?.label === 'string' ? action.label : null
  return (
    <StepFrame
      open={open}
      onOpenChange={onOpenChange}
      focus={() => headingRef.current?.focus()}
    >
      <form
        noValidate
        onSubmit={submit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <SheetBar
          title={name}
          description={`Étape ${step} sur ${steps.length} : ${title}`}
          steps={
            <SheetSteps
              current={String(step)}
              onSelect={(key) => onSelect(Number(key))}
              steps={steps.map((item, index) => ({
                key: String(index + 1),
                ...item,
              }))}
            />
          }
          onBack={onBack}
          action={
            action && (
              <SheetBarAction
                type="submit"
                label={word ?? 'Suivant'}
                icon={
                  word === null ? (
                    <ChevronRightIcon aria-hidden strokeWidth={2.6} />
                  ) : undefined
                }
                loading={action.loading}
                disabled={action.disabled}
              />
            )
          }
        />
        {/* The step's button is the bar's, on a phone and beside the page
            (#385). */}
        <StepFrameBody title={heading ?? title} headingRef={headingRef}>
          {body}
        </StepFrameBody>
      </form>
    </StepFrame>
  )
}
