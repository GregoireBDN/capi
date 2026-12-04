import { CountPill } from '@capi/ui'
import { PageTabs } from '#/components/app-shell/PageTabs'
import { plural } from '#/lib/plural'
import { useKnownReviewCount } from '#/lib/review-count'
import { ROUTES } from '#/lib/routes'

export type MovementsTab = 'summary' | 'operations'

/**
 * « Résumé · Opérations » (#498, #505): Mouvements and Opérations as two
 * tabs of one page (they were a « ⋮ » item and a breadcrumb, #393). The
 * month shown is carried (none from « Toutes les dates »); « Opérations »
 * carries the number of transactions to review, as the sidebar's
 * « Mouvements » does.
 */
export function MovementsTabs({
  current,
  month,
}: {
  current: MovementsTab
  /** The month in the URL (`YYYY-MM`, `all`), if any. */
  month?: string
}) {
  const reviewCount = useKnownReviewCount()
  const search: Record<string, string> =
    month && month !== 'all' ? { month } : {}
  return (
    <PageTabs
      label="Mouvements"
      current={current}
      search={() => search}
      tabs={[
        { key: 'summary', to: ROUTES.spending, label: 'Résumé' },
        {
          key: 'operations',
          to: ROUTES.transactions,
          label: 'Opérations',
          badge: reviewCount !== null && reviewCount > 0 && (
            <CountPill
              // A round disc, not a tag (the owner, #434), like a
              // notification on a phone, on the label's capitals on a
              // computer.
              className="absolute bottom-[calc(100%-0.45em)] left-[calc(100%-0.1em)] h-[18px] min-w-[18px] px-0.5 text-[10px] md:top-1/2 md:bottom-auto md:left-full md:ml-1.5 md:h-[20px] md:min-w-[20px] md:-translate-y-[calc(50%+1px)] md:px-0 md:text-[11px]"
              value={reviewCount}
              label={plural(
                reviewCount,
                'opération à revoir',
                'opérations à revoir',
              )}
            />
          ),
        },
      ]}
    />
  )
}
