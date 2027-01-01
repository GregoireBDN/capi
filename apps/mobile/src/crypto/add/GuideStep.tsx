import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { GuideOpen, GuideStepView } from '#/bank-guide/Guide'
import { Failure } from '#/steps/parts'
import { Card } from '#/ui/Card'
import { AddPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'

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
  onNext,
  onBack,
}: {
  place: CryptoPlace
  guide: BankGuide
  on: GuidePlace
  step: number
  /** The phone's files open from here. */
  last?: boolean
  busy?: boolean
  failure?: string | null
  onNext: () => void
  onBack: () => void
}) {
  const inPanel = useInPanel()
  const at = { choice: guide, place: on, step }
  const drawn = <GuideStepView at={at} />
  return (
    <AddPage
      title={place.name}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      action={last ? undefined : <GuideOpen at={at} />}
      next={{ label: last ? 'Déposer' : 'Suivant', busy, onPress: onNext }}
    >
      {/* A white card: the drawing and its words never sit on the blue. */}
      {inPanel ? drawn : <Card style={{ padding: 12 }}>{drawn}</Card>}
      {!last && !inPanel && <GuideOpen at={at} onBlue />}
      <Failure>{failure}</Failure>
    </AddPage>
  )
}
