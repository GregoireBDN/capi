import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { WelcomeStep } from '@capi/shared/welcome'
import {
  BankGuideList,
  BankGuideMark,
  BankGuideOpen,
  BankGuidePlaces,
  BankGuideStep,
  useBankGuide,
} from '#/components/bank-guide'
import { StepTitle, Way } from '#/components/steps'
import { FileUpIcon } from 'lucide-react'
import { BankStep } from './BankStep'
import { useStatementPicker } from './WaysStep'

/**
 * « Déposer un relevé » on the welcome's own blue screens (#1594; never a
 * panel over the welcome): the banks, where the file is (its site, its
 * app, or « J’ai déjà mon fichier »), then the chosen bank's drawn
 * screens. The last one takes the file, dropped on it or picked;
 * it goes to an account at that bank.
 */
export function GuideStep({
  onFile,
  onBack,
}: {
  /** The statement, and its bank's name (none for « Autre banque »). */
  onFile: (file: File, bank?: string) => void
  onBack: () => void
}) {
  const guide = useBankGuide()
  const { at, last, choice, asks } = guide
  const name = choice === 'other' ? 'Autre banque' : choice?.name
  const send = (file: File) =>
    onFile(file, choice && choice !== 'other' ? choice.name : undefined)
  const picker = useStatementPicker(send)
  return (
    <>
      <StepTitle
        title={
          choice && choice !== 'other' ? (
            <span className="flex items-center gap-3">
              <BankGuideMark guide={choice} />
              {name}
            </span>
          ) : (
            (name ?? 'Ta banque ?')
          )
        }
        note={guide.placeWords ?? undefined}
      />
      {at ? (
        // A white card: the drawing and its words never sit on the blue.
        <div className="card-surface rounded-card p-3">
          <BankGuideStep
            at={at}
            drop={{ onOpen: picker.open, onFiles: ([file]) => send(file) }}
          />
        </div>
      ) : (
        <div className="welcome-card space-y-3">
          {asks ? (
            <>
              <BankGuidePlaces guide={asks} onPick={guide.setPlace} />
              <Way
                icon={<FileUpIcon />}
                label="J’ai déjà mon fichier"
                onSelect={picker.open}
              />
            </>
          ) : (
            <BankGuideList onPick={guide.pick} />
          )}
        </div>
      )}
      {!last && <BankGuideOpen at={at} onBlue />}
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
 * and the statement's (the bank, then its export). Nothing on any other
 * step.
 */
export function AsideStep({
  step,
  onFile,
  onBack,
}: {
  step: WelcomeStep
  onFile: (file: File, bank?: string) => void
  onBack: () => void
}) {
  if (step === 'bank') return <BankStep onBack={onBack} />
  if (step === 'guide') return <GuideStep onFile={onFile} onBack={onBack} />
  return null
}
