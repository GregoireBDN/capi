import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CalendarRange, FileUp, NotebookPen } from 'lucide-react-native'
import { View } from 'react-native'
import { currentMonth } from '@capi/shared/calendar'
import { Loading } from '#/home/Quiet'
import { yearOf } from '#/lib/months'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { coverageQuery } from '#/operations/queries'
import { openPage, switchReview } from '#/review/open'
import { yearReviewQuery } from '#/review/queries'
import {
  Increase,
  SavedByMonth,
  YearBar,
  YearCategories,
  YearTiles,
  YearTop,
} from '#/review/YearParts'
import { askMonth } from '#/ui/ask-month'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Pinned } from '#/nav/head-slot'

/** `?year=YYYY`, the web's own; anything else is the year the API picks. */
function yearAsked(value: string | undefined): number | undefined {
  const year = Number(value)
  return Number.isInteger(year) && year >= 2000 && year <= 2099
    ? year
    : undefined
}

/**
 * « Bilan de l'année » (#666, the owner's « A. Le chiffre, puis les mois »):
 * money in and out over the year with what the gap leaves, the twelve
 * months as rings, the categories that cost the most and the one that grew
 * the most, then the net worth, the subscriptions and the envelopes. A
 * month of the picker or of the rings leaves the year for its own review.
 */
function YearReview() {
  const params = useLocalSearchParams<{ year?: string }>()
  const year = yearAsked(params.year)
  const review = useQuery(yearReviewQuery(year))
  const months = useQuery(coverageQuery).data?.months ?? []
  const { data } = review
  const today = currentMonth()
  const shown = year ?? data?.period.year ?? yearOf(today)
  const show = (next: number) => router.setParams({ year: String(next) })
  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <PageHeader
          title="Bilan"
          icon={NotebookPen}
          back={{ label: 'Menu', href: '/menu' }}
        />
        <Pinned>
          <YearBar
            year={shown}
            min={Math.min(data?.years[0] ?? shown, shown)}
            max={Math.max(yearOf(today), shown)}
            onChange={show}
            onOpen={() =>
              askMonth({
                month: null,
                current: today,
                max: today,
                firstYear: Math.min(data?.years[0] ?? shown, shown),
                withData: new Set(months),
                onPick: (month) => switchReview(`/month-review?month=${month}`),
                onYear: show,
              })
            }
          />
        </Pinned>
      </View>
      {!data &&
        (review.isError ? (
          <LoadError
            error={review.error}
            busy={review.isFetching}
            onRetry={() => void review.refetch()}
          />
        ) : (
          <View accessibilityLabel="Chargement" style={{ gap: 11 }}>
            <Loading />
            <Loading />
          </View>
        ))}
      {data &&
        (data.period.status === 'empty' ? (
          <EmptyState
            icon={CalendarRange}
            title={`Pas d’opérations en ${data.period.year}`}
          >
            <Button
              icon={FileUp}
              label="Importer un relevé"
              onPress={() => openPage('/import')}
            />
          </EmptyState>
        ) : (
          <>
            <YearTop data={data} />
            <SavedByMonth data={data} />
            <YearCategories data={data} />
            <Increase data={data} />
            <YearTiles data={data} />
          </>
        ))}
    </Screen>
  )
}

export default function YearReviewRoute() {
  return (
    <Gated path="/year-review">
      <YearReview />
    </Gated>
  )
}
