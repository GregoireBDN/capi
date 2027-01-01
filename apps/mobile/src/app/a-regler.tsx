import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { FIX_TITLES } from '@capi/shared/month-review'
import type { FixKey } from '@capi/shared/month-review'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { MergePages } from '#/merge/MergePages'
import { FixBody } from '#/review/FixPage'
import { IntegrityCrown, useIntegrityHeading } from '#/review/Integrity'
import { FIX_ICONS } from '#/review/Fixes'
import type { ToMerge } from '#/review/Integrity'
import { monthCloseQuery } from '#/review/queries'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

const isFix = (value: unknown): value is FixKey =>
  typeof value === 'string' && value in FIX_TITLES

/**
 * A step left before the month's close, a half panel opened from « À
 * régler »: what it found, line by line, and the key that leads to where
 * it is fixed.
 */
export default function FixPanel() {
  const theme = useTheme()
  const params = useLocalSearchParams<{ month: string; fix: string }>()
  const fix = isFix(params.fix) ? params.fix : 'imports'
  const review = useQuery(monthCloseQuery(params.month))
  const heading = useIntegrityHeading(params.month)
  // A merge takes the list's place: never a panel over a panel.
  const [merging, setMerging] = useState<ToMerge | null>(null)
  if (merging)
    return (
      <Sheet>
        <MergePages
          {...merging}
          onBack={() => setMerging(null)}
          onDone={() => setMerging(null)}
        />
      </Sheet>
    )
  return (
    <Sheet>
      {review.isError && !review.data && (
        <LoadError
          error={review.error}
          busy={review.isFetching}
          onRetry={() => void review.refetch()}
        />
      )}
      {review.data && (
        <PanelPage
          {...(fix === 'integrity'
            ? { title: heading, crown: <IntegrityCrown month={params.month} /> }
            : {
                title: FIX_TITLES[fix],
                leading: <Disc icon={FIX_ICONS[fix]} color={theme.over} />,
              })}
          foot={30}
        >
          <FixBody
            fix={fix}
            review={review.data}
            onMerge={(merge) => {
              haptic.open()
              setMerging(merge)
            }}
          />
        </PanelPage>
      )}
    </Sheet>
  )
}
