import { PageTabs } from '#/components/app-shell/PageTabs'
import { currentMonth, shiftMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'

export type ReviewTab = 'month' | 'year'

/**
 * « Mois · Année » (#712, epic #715): the month's and the year's reviews
 * are one « Bilans » entry, the same tabs as Mouvements' and Budget's.
 * `/month-review` and `/year-review` keep their URLs; each tab carries the
 * period in view: the month's year to the year, and the year's last month
 * (never after this one) back to the month.
 */
export function ReviewTabs({
  current,
  month,
  year,
  now,
}: {
  current: ReviewTab
  /** The month review's month in the URL (`YYYY-MM`), if any. */
  month?: string
  /** The year review's year in the URL, if any. */
  year?: number
  /** Today, for tests. */
  now?: Date
}) {
  // The month review opens on the previous month when none is given.
  const defaultMonth = shiftMonth(currentMonth(now), -1)
  return (
    <PageTabs
      label="Bilans"
      current={current}
      search={(tab): Record<string, string | number> => {
        if (tab.key === 'year') {
          if (current === 'year') return year ? { year } : {}
          return { year: Number((month ?? defaultMonth).slice(0, 4)) }
        }
        if (current === 'month') return month ? { month } : {}
        const defaultYear = Number(defaultMonth.slice(0, 4))
        if (!year || year === defaultYear) return {}
        // A past year's December; this year's month in January (the
        // default month is still last December then).
        return { month: year < defaultYear ? `${year}-12` : currentMonth(now) }
      }}
      tabs={[
        { key: 'month', to: ROUTES.monthReview, label: 'Mois' },
        { key: 'year', to: ROUTES.yearReview, label: 'Année' },
      ]}
    />
  )
}
