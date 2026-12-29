import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { WelcomeStep } from '@capi/shared/welcome'
import {
  BankGuideList,
  BankGuideOpen,
  BankGuidePlaces,
  BankGuideStep,
  useBankGuide,
} from '#/components/bank-guide'
import { BankStep } from './BankStep'
import { StepTitle } from './parts'
import { useStatementPicker } from './WaysStep'

/**
 * « Où trouver mon fichier ? » on the welcome's own blue screen (#1594;
 * never a panel over the welcome): the banks, then the chosen one's drawn
 * screens. The last key opens the file picker, as « Déposer un relevé ».
 */
export function GuideStep({
  onFile,
  onBack,
}: {
  onFile: (file: File) => void
  onBack: () => void
}) {
  const picker = useStatementPicker(onFile)
  const guide = useBankGuide()
  const { at, last, choice, asks } = guide
  const name = choice === 'other' ? 'Autre banque' : choice?.name
  return (
    <>
      {/* « Ouvrir » on the line of the place: the bank's name keeps the width. */}
      <div className="relative">
        <StepTitle
          title={name ?? 'Ta banque ?'}
          note={guide.placeWords ?? undefined}
        />
        <div className="absolute right-0 bottom-0">
          <BankGuideOpen at={at} />
        </div>
      </div>
      {at ? (
        // A white card: the drawing and its words never sit on the blue.
        <div className="card-surface rounded-card p-3">
          <BankGuideStep at={at} />
        </div>
      ) : (
        <div className="welcome-card space-y-3">
          {asks ? (
            <BankGuidePlaces guide={asks} onPick={guide.setPlace} />
          ) : (
            <BankGuideList onPick={guide.pick} />
          )}
        </div>
      )}
      <div
        className={cn(
          'mt-auto grid gap-2 sm:mt-0',
          at !== null && 'grid-cols-2',
        )}
      >
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          onClick={() => {
            if (!guide.back()) onBack()
          }}
        >
          {at ? 'Précédent' : 'Retour'}
        </Button>
        {at !== null && (
          <Button
            size="lg"
            fullWidth
            onClick={() => (last ? picker.open() : guide.next())}
          >
            {last ? 'Déposer' : 'Suivant'}
          </Button>
        )}
      </div>
      {picker.field}
    </>
  )
}

/**
 * The two screens beside the first one's ways: « Ta banque » to connect,
 * and the export guide. Nothing on any other step.
 */
export function AsideStep({
  step,
  onFile,
  onBack,
}: {
  step: WelcomeStep
  onFile: (file: File) => void
  onBack: () => void
}) {
  if (step === 'bank') return <BankStep onBack={onBack} />
  if (step === 'guide') return <GuideStep onFile={onFile} onBack={onBack} />
  return null
}
