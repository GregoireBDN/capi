import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { cn } from '@capi/ui/lib/utils'
import { BankGuideOpen, BankGuideStep } from '#/components/bank-guide'
import { AddPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'
import { Failure } from './WaysStep'

/**
 * One drawn screen of the way to a platform's file or a wallet's address
 * (#1954), the same drawings as a bank's (#1594). The last one of a file is
 * Capi's own: « Déposer ».
 */
export function GuideStep({
  place,
  guide,
  on,
  step,
  last = false,
  busy = false,
  failure = null,
  onFile,
  onNext,
  onBack,
}: {
  place: CryptoPlace
  guide: BankGuide
  on: GuidePlace
  step: number
  /** The file is dropped from here. */
  last?: boolean
  busy?: boolean
  failure?: string | null
  /** A file dropped on the last screen. */
  onFile?: (file: File) => void
  onNext: () => void
  onBack: () => void
}) {
  const inPanel = useInPanel()
  const at = { choice: guide, place: on, step }
  return (
    <AddPage
      title={place.name}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      action={last ? undefined : <BankGuideOpen at={at} />}
      next={{
        label: last ? 'Déposer' : 'Suivant',
        busy,
        onSelect: onNext,
      }}
    >
      {/* A white card: the drawing and its words never sit on the blue. */}
      <div className={cn(!inPanel && 'card-surface rounded-card p-3')}>
        <BankGuideStep
          at={at}
          drop={{ onOpen: onNext, onFiles: ([file]) => onFile?.(file) }}
        />
      </div>
      {!last && !inPanel && <BankGuideOpen at={at} onBlue />}
      <Failure text={failure} />
    </AddPage>
  )
}
