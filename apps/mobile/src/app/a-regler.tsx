import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { FIX_TITLES } from '@capi/shared/month-review'
import type { FixKey } from '@capi/shared/month-review'
import { PanelPage } from '#/budget/PanelPage'
import { useTheme } from '#/lib/theme'
import { FixBody } from '#/review/FixPage'
import { FIX_ICONS } from '#/review/Fixes'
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
          title={FIX_TITLES[fix]}
          leading={<Disc icon={FIX_ICONS[fix]} color={theme.over} />}
          foot={30}
        >
          <FixBody fix={fix} review={review.data} />
        </PanelPage>
      )}
    </Sheet>
  )
}
