import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { YearReviewPage } from '#/components/year-review/YearReviewPage'

/** `?year=YYYY` (absent = the year the API picks); invalid values are dropped. */
const searchSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2099).optional().catch(undefined),
})

export const Route = createFileRoute('/_app/year-review')({
  // Its year is in the month bar, like a month page's month (#401).
  staticData: {
    monthBar: true,
    // « Mois · Année », one « Bilans » entry (#712).
    pageTabs: { page: 'reviews', tab: 'year' },
  },
  validateSearch: (search: Record<string, unknown>) => {
    const { year } = searchSchema.parse(search)
    return year ? { year } : {}
  },
  head: () => ({ meta: [{ title: 'Bilan de l’année · Capi' }] }),
  component: YearReviewRoute,
})

function YearReviewRoute() {
  const { year } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <YearReviewPage
      year={year}
      onYearChange={(next) =>
        void navigate({ search: { year: next }, resetScroll: false })
      }
    />
  )
}
