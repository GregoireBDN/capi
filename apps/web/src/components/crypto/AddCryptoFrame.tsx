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
import { ChevronRightIcon, CompassIcon, ListChecksIcon } from 'lucide-react'
import type { FormEvent, ReactNode, RefObject } from 'react'
import { routeSteps, STEP_COUNT } from './add-crypto-steps'
import type { Screen } from './add-crypto-steps'

/** The step's button: a word, or the bar's › once a choice is made. */
export interface StepAction {
  label: ReactNode
  loading?: boolean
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

/** The flow's bar: title, steps, back and the step's button. */
function AddCryptoBar({
  title,
  action,
  place,
}: {
  title: string
  action: StepAction | null
  place: StepPlace
}) {
  const { step, routeScreen } = place
  const [second, third] = routeSteps(routeScreen)
  const word = typeof action?.label === 'string' ? action.label : null
  return (
    <SheetBar
      title="Ajouter des cryptos"
      description={`Étape ${step} sur ${STEP_COUNT} : ${title}`}
      steps={
        <SheetSteps
          current={String(step)}
          onSelect={(key) => place.onSelect(Number(key))}
          steps={[
            { key: '1', label: 'Origine', icon: <CompassIcon aria-hidden /> },
            { key: '2', ...second, disabled: step < 2 && !place.sourceChosen },
            {
              key: '3',
              ...third,
              disabled: step < 3 && place.entryScreen === null,
            },
            {
              key: '4',
              label: 'Vérifier',
              icon: <ListChecksIcon aria-hidden />,
              disabled: step < 4,
            },
          ]}
        />
      }
      onBack={place.onBack}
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
  )
}

/** The flow's sheet on a phone, its dialog beside the page. */
export function AddCryptoFrame({
  open,
  onOpenChange,
  headingRef,
  title,
  body,
  action,
  onSubmit,
  place,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  headingRef: RefObject<HTMLHeadingElement | null>
  title: string
  body: ReactNode
  action: StepAction | null
  onSubmit: () => void
  place: StepPlace
}) {
  const isMobile = useIsMobile()
  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }
  const content = (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <AddCryptoBar title={title} action={action} place={place} />
      <div
        data-sheet-scroll=""
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-4"
      >
        {/* The screen's question, on a line of its own. */}
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="pb-3 text-lg leading-snug font-semibold outline-none"
        >
          {title}
        </h3>
        {body}
      </div>
      {/* Beside the page: the step's button at the end; on a phone it is
          the bar's round button (#385). */}
    </form>
  )
  return isMobile ? (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="screen">{content}</SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(40rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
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
