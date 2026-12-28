import { ArrowRightIcon, FileUpIcon } from 'lucide-react'
import { FormSheetBody, HalfFormSheet } from '#/components/sheets'
import { BankGuideList, BankGuideStep } from './BankGuide'
import { useBankGuide } from './useBankGuide'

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
  const guide = useBankGuide(bankName)
  const { at, last } = guide
  const choice = at?.choice ?? null
  function leave() {
    onClose()
    guide.reset()
  }
  return (
    <HalfFormSheet
      open={open}
      onClose={leave}
      title={choice === 'other' ? 'Autre banque' : (choice?.name ?? '')}
      description="Les étapes pour télécharger un relevé depuis ta banque"
      onBack={() => void guide.back()}
      loading={false}
      main={
        last
          ? { icon: FileUpIcon, label: 'Déposer un relevé' }
          : { icon: ArrowRightIcon, label: 'Suivant' }
      }
      onSubmit={() => {
        if (!last) return guide.next()
        leave()
        onDrop()
      }}
      page={
        choice === null
          ? {
              title: 'Ta banque ?',
              content: (
                <FormSheetBody className="pt-1 pb-6">
                  <BankGuideList onPick={guide.pick} />
                </FormSheetBody>
              ),
            }
          : undefined
      }
    >
      {at && <BankGuideStep at={at} onPlace={guide.setPlace} />}
    </HalfFormSheet>
  )
}
