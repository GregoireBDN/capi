import { bankGuideFor } from '@capi/shared/bank-guides'
import { ArrowRightIcon, FileUpIcon } from 'lucide-react'
import { useState } from 'react'
import { FormSheetBody, HalfFormSheet } from '#/components/sheets'
import {
  BankGuideList,
  BankGuideStep,
  choiceLength,
} from './BankGuide'
import type { GuideChoice } from './BankGuide'

/**
 * « Où trouver mon fichier ? » (#1594): a half panel, the banks first, then
 * the chosen bank's drawn screens one by one. The last is Capi's own, and
 * its key hands over to the file picker. An account whose bank has a guide
 * opens it at once.
 */
export function BankGuideSheet({
  open,
  bankName,
  onClose,
  onDrop,
}: {
  open: boolean
  /** The bank of the account the file goes to, when it names one. */
  bankName?: string | null
  onClose: () => void
  /** The guide is over: the file picker opens. */
  onDrop: () => void
}) {
  const [picked, setPicked] = useState<{ choice: GuideChoice | null } | null>(
    null,
  )
  const [step, setStep] = useState(0)
  const choice = picked ? picked.choice : bankGuideFor(bankName)
  const pick = (next: GuideChoice | null) => {
    setPicked({ choice: next })
    setStep(0)
  }
  const last = choice !== null && step === choiceLength(choice) - 1
  function leave() {
    onClose()
    setPicked(null)
    setStep(0)
  }
  return (
    <HalfFormSheet
      open={open}
      onClose={leave}
      title={choice === 'other' ? 'Une autre banque' : (choice?.name ?? '')}
      description="Les étapes pour télécharger un relevé depuis ta banque"
      onBack={() => (step > 0 ? setStep(step - 1) : pick(null))}
      loading={false}
      main={
        last
          ? { icon: FileUpIcon, label: 'Déposer un relevé' }
          : { icon: ArrowRightIcon, label: 'Suivant' }
      }
      onSubmit={() => {
        if (!last) return setStep(step + 1)
        leave()
        onDrop()
      }}
      page={
        choice === null
          ? {
              title: 'Ta banque ?',
              content: (
                <FormSheetBody className="pt-1 pb-6">
                  <BankGuideList onPick={pick} />
                </FormSheetBody>
              ),
            }
          : undefined
      }
    >
      {choice !== null && <BankGuideStep choice={choice} step={step} />}
    </HalfFormSheet>
  )
}
