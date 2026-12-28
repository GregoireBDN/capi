import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useState } from 'react'
import type { WelcomeStep } from '@capi/shared/welcome'
import {
  BankGuideList,
  BankGuideStep,
  choiceLength,
} from '#/components/bank-guide'
import type { GuideChoice } from '#/components/bank-guide'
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
  const [choice, setChoice] = useState<GuideChoice | null>(null)
  const [step, setStep] = useState(0)
  const pick = (next: GuideChoice | null) => {
    setChoice(next)
    setStep(0)
  }
  const last = choice !== null && step === choiceLength(choice) - 1
  const name = choice === 'other' ? 'Autre banque' : choice?.name
  return (
    <>
      <StepTitle title={name ?? 'Ta banque ?'} />
      {choice === null ? (
        <div className="welcome-card space-y-3">
          <BankGuideList onPick={pick} />
        </div>
      ) : (
        // A white card: the drawing and its words never sit on the blue.
        <div className="card-surface rounded-card p-3">
          <BankGuideStep choice={choice} step={step} />
        </div>
      )}
      <div
        className={cn(
          'mt-auto grid gap-2 sm:mt-0',
          choice !== null && 'grid-cols-2',
        )}
      >
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          onClick={() => {
            if (choice === null) onBack()
            else if (step > 0) setStep(step - 1)
            else pick(null)
          }}
        >
          Retour
        </Button>
        {choice !== null && (
          <Button
            size="lg"
            fullWidth
            onClick={() => (last ? picker.open() : setStep(step + 1))}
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
