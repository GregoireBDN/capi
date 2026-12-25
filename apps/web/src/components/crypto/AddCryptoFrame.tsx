import { SheetBar, SheetBarAction, SheetSteps } from '@capi/ui'
import { ChevronRightIcon, CompassIcon, ListChecksIcon } from 'lucide-react'
import type { FormEvent, ReactNode, RefObject } from 'react'
import { routeSteps } from './add-crypto-steps'
import type { Screen } from './add-crypto-steps'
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

/** Where the flow is, for the steps of the bar. */
interface StepPlace {
  step: number
  /** The route's screen to name the 2nd and 3rd steps after. */
  routeScreen: Screen
  /** The 2nd step can be reached (a source is chosen). */
  sourceChosen: boolean
  /** The 3rd step's screen when its choice is already made. */
  entryScreen: Screen | null
  onSelect: (step: number) => void
  onBack?: () => void
}

/** The first step of both flows: where the cryptos come from. */
export const ORIGIN_STEP: FlowStep = {
  label: 'Origine',
  icon: <CompassIcon aria-hidden />,
}

/** The last step of both flows: the summary. */
export const CHECK_STEP: FlowStep = {
  label: 'Vérifier',
  icon: <ListChecksIcon aria-hidden />,
}

/**
 * A crypto flow's sheet on a phone, its dialog beside the page: the bar
 * (name, steps, back and the step's button), then the step's question and
 * body. « Ajouter des cryptos » and « Changer de source » (#1282) share it.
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

/** « Ajouter des cryptos »: its four steps, named after the source chosen. */
export function AddCryptoFrame({
  place,
  ...frame
}: Omit<
  Parameters<typeof CryptoStepsFrame>[0],
  'name' | 'steps' | 'step' | 'onSelect' | 'onBack'
> & { place: StepPlace }) {
  const { step } = place
  const [second, third] = routeSteps(place.routeScreen)
  return (
    <CryptoStepsFrame
      {...frame}
      name="Ajouter des cryptos"
      step={step}
      onSelect={place.onSelect}
      onBack={place.onBack}
      steps={[
        ORIGIN_STEP,
        { ...second, disabled: step < 2 && !place.sourceChosen },
        { ...third, disabled: step < 3 && place.entryScreen === null },
        { ...CHECK_STEP, disabled: step < 4 },
      ]}
    />
  )
}
