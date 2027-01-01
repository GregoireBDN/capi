import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { FIX_TITLES, fixesLeft } from '@capi/shared/month-review'
import type { FixKey } from '@capi/shared/month-review'
import type { MonthCloseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { FixBody } from '#/review/FixPage'
import { FixList } from '#/review/Fixes'
import { integrityQuery, monthCloseQuery } from '#/review/queries'
import { LoadError } from '#/ui/LoadError'
import { PanelPage } from '#/ui/PanelPage'
import { PanelPages } from '#/ui/PanelPages'
import { backTo } from '#/ui/PanelTop'
import { Sheet } from '#/ui/Sheet'

const isFix = (value: unknown): value is FixKey =>
  typeof value === 'string' && value in FIX_TITLES

/**
 * « À régler », a half panel opened from Bilan's pill (#1900): the steps
 * left before the month's close, then the one that was tapped, what it found
 * line by line and the key that leads to where it is fixed. With `fix`, that
 * step alone.
 */
export default function FixPanel() {
  const params = useLocalSearchParams<{ month: string; fix?: string }>()
  const review = useQuery(monthCloseQuery(params.month))
  return (
    <Sheet>
      {review.isError && !review.data && (
        <LoadError
          error={review.error}
          busy={review.isFetching}
          onRetry={() => void review.refetch()}
        />
      )}
      {review.data &&
        (isFix(params.fix) ? (
          <Step fix={params.fix} review={review.data} />
        ) : (
          <Steps review={review.data} />
        ))}
    </Sheet>
  )
}

function Steps({ review }: { review: MonthCloseDto }) {
  const isOn = useModules()
  const integrity = useQuery(integrityQuery(review.month))
  const fixes = fixesLeft(review, integrity, isOn('subscriptions'))
  // The step stays drawn while its page slides away.
  const [fix, setFix] = useState<FixKey>()
  const [step, setStep] = useState(0)
  return (
    <PanelPages step={step} onStep={setStep} locked={step === 0}>
      {[
        <PanelPage key="list" title="À régler" foot={30}>
          <FixList
            month={review.month}
            fixes={fixes}
            onStep={(next) => {
              haptic.open()
              setFix(next)
              setStep(1)
            }}
          />
        </PanelPage>,
        fix ? (
          <Step
            key="step"
            fix={fix}
            review={review}
            onBack={() => setStep(0)}
          />
        ) : null,
      ]}
    </PanelPages>
  )
}

function Step({
  fix,
  review,
  onBack,
}: {
  fix: FixKey
  review: MonthCloseDto
  onBack?: () => void
}) {
  return (
    <PanelPage title={FIX_TITLES[fix]} back={backTo(onBack)} foot={30}>
      <FixBody fix={fix} review={review} />
    </PanelPage>
  )
}
