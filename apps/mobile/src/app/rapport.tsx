import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { reportTitle } from '@capi/shared/month-review'
import { PanelPage } from '#/budget/PanelPage'
import { monthCloseQuery } from '#/review/queries'
import { Changes, Report } from '#/review/ReportPage'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * « Rapport du mois », a half panel opened by « Catégories · Voir › »: every
 * figure of the month's report. With `on=changes` (« Modifié depuis la
 * clôture », on a closed month), only what moved since.
 */
export default function ReportPanel() {
  const { month, on } = useLocalSearchParams<{ month: string; on?: string }>()
  const review = useQuery(monthCloseQuery(month))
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
        (on === 'changes' ? (
          <PanelPage title="Modifié depuis la clôture" foot={30}>
            <Changes changes={review.data.changes} bare />
          </PanelPage>
        ) : (
          <PanelPage title={reportTitle(month)} foot={30}>
            <Report review={review.data} />
          </PanelPage>
        ))}
    </Sheet>
  )
}
