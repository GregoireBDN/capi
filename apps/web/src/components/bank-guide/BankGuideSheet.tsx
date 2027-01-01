import { ArrowLeftIcon, ArrowRightIcon, FileUpIcon } from 'lucide-react'
import { FormSheetBody, HalfFormSheet } from '#/components/sheets'
import {
  BankGuideList,
  BankGuideMark,
  BankGuideOpen,
  BankGuideStep,
} from './BankGuide'
import { BankGuidePlaces } from './PlaceChoice'
import { useBankGuide } from './useBankGuide'

/**
 * « Où trouver mon fichier ? » (#1594): a half panel, the banks first, then
 * the chosen bank's drawn screens one by one. The last is Capi's own, and
 * takes a dropped file, or its key hands over to the file picker. An account whose bank has a guide
 * opens it at once.
 */
export function BankGuideSheet({
  open,
  bankName,
  onClose,
  onDrop,
  onFiles,
}: {
  open: boolean
  /** The bank of the account the file goes to, when it names one. */
  bankName?: string | null
  onClose: () => void
  /** The guide is over: the file picker opens. */
  onDrop: () => void
  /** The bank's files, dropped on the last screen. */
  onFiles: (files: File[]) => void
}) {
  const guide = useBankGuide(bankName)
  const { at, last, choice, asks } = guide
  function leave() {
    onClose()
    guide.reset()
  }
  /** To the file picker, the panel gone. */
  function choose() {
    leave()
    onDrop()
  }
  /** Before the steps: the bank, then the place when it has two. */
  function page() {
    if (choice === null)
      return {
        title: 'Ta banque ?',
        content: (
          <FormSheetBody className="pt-1 pb-6">
            <BankGuideList onPick={guide.pick} />
          </FormSheetBody>
        ),
      }
    if (asks)
      return {
        title: (
          <span className="flex items-center gap-2">
            <BankGuideMark guide={asks} />
            {asks.name}
          </span>
        ),
        onBack: () => void guide.back(),
        content: (
          <FormSheetBody className="pt-1 pb-6">
            <BankGuidePlaces guide={asks} onPick={guide.setPlace} />
          </FormSheetBody>
        ),
      }
    return undefined
  }
  return (
    <HalfFormSheet
      open={open}
      onClose={leave}
      title={
        <span className="flex items-center gap-2">
          {choice && choice !== 'other' && (
            // At 320 px the name needs the room beside « Ouvrir ».
            <span className="max-[350px]:hidden">
              <BankGuideMark guide={choice} />
            </span>
          )}
          <span className="flex flex-col gap-[3px]">
            <span>
              {choice === 'other' ? 'Autre banque' : (choice?.name ?? '')}
            </span>
            {guide.placeWords && (
              <span className="text-muted-foreground text-[13px] leading-none font-medium">
                {guide.placeWords}
              </span>
            )}
          </span>
        </span>
      }
      description="Les étapes pour télécharger un relevé depuis ta banque"
      onBack={() => void guide.back()}
      action={<BankGuideOpen at={at} />}
      loading={false}
      main={
        last
          ? { icon: FileUpIcon, label: 'Déposer un relevé' }
          : { icon: ArrowRightIcon, label: 'Suivant' }
      }
      second={{
        icon: ArrowLeftIcon,
        label: 'Précédent',
        variant: 'secondary',
        onClick: () => void guide.back(),
      }}
      onSubmit={() => {
        if (!last) return guide.next()
        choose()
      }}
      page={page()}
    >
      {at && (
        <BankGuideStep
          at={at}
          drop={{
            onOpen: choose,
            onFiles: (files) => {
              leave()
              onFiles(files)
            },
          }}
        />
      )}
    </HalfFormSheet>
  )
}
