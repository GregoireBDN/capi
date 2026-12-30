import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { NotebookPen, TriangleAlert, Waypoints } from 'lucide-react-native'
import { View } from 'react-native'
import { currentMonth, isMonth, shiftMonth } from '@capi/shared/calendar'
import { fixesLeft } from '@capi/shared/month-review'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'
import { AskRow } from '#/assistants/AskRow'
import type { MonthCloseDto } from '#/api/types.gen'
import { Loading } from '#/home/Quiet'
import { SharedBudgets } from '#/home/SharedBudgets'
import { yearOf } from '#/lib/months'
import { sharedBudgetsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { coverageQuery } from '#/operations/queries'
import { Categories } from '#/review/Categories'
import { CloseKey } from '#/review/CloseKey'
import { Fixes } from '#/review/Fixes'
import { MonthBudget } from '#/review/MonthBudget'
import { MonthTop } from '#/review/MonthTop'
import { Note } from '#/review/Note'
import { openPage, openReport, showMonth, switchReview } from '#/review/open'
import { integrityQuery, monthCloseQuery } from '#/review/queries'
import { askMonth } from '#/ui/ask-month'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { MonthBar } from '#/ui/Months'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { Pinned } from '#/nav/head-slot'

/** ‹ the month ›; « Toute l’année » in its picker while the year's page is on. */
function ReviewMonth({ month, previous }: { month: string; previous: string }) {
  const today = currentMonth()
  const isOn = useModules()
  const months = useQuery(coverageQuery).data?.months ?? []
  const pick = (next: string) => showMonth(next, previous)
  return (
    <Pinned>
      <MonthBar
        month={month}
        max={today}
        onChange={pick}
        onOpen={() =>
          askMonth({
            month,
            current: today,
            max: today,
            firstYear: yearOf(months.at(0) ?? today),
            withData: new Set(months),
            onPick: pick,
            onYear: isOn('year-review')
              ? (year) => switchReview(`/year-review?year=${year}`)
              : undefined,
          })
        }
      />
    </Pinned>
  )
}

/**
 * « Bilan du mois » (#541, the owner's « La réponse d'abord »): the month's
 * answer first (money in, money out, what the gap leaves; the budget), then
 * only what is left to fix, the largest categories, the note, and
 * « Clôturer » or « Rouvrir ». `?month=` is the web's own; without it, the
 * month before this one.
 */
function MonthReview() {
  const params = useLocalSearchParams<{ month?: string }>()
  const previous = shiftMonth(currentMonth(), -1)
  const month = params.month && isMonth(params.month) ? params.month : previous
  const review = useQuery(monthCloseQuery(month))
  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <PageHeader
          title="Bilan"
          icon={NotebookPen}
          back={{ label: 'Menu', href: '/menu' }}
        />
        <ReviewMonth month={month} previous={previous} />
      </View>
      {!review.data &&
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
      {review.data && <Found review={review.data} />}
    </Screen>
  )
}

function Found({ review }: { review: MonthCloseDto }) {
  const { month } = review
  const isOn = useModules()
  const theme = useTheme()
  // A step of its own (#427), left to fix once its checks found something.
  const integrity = useQuery(integrityQuery(month))
  const fixes = fixesLeft(review, integrity, isOn('subscriptions'))
  const report = review.closedReport ?? review.report
  const closed = review.status === 'closed'
  return (
    <>
      <MonthTop report={report} period={review.period} closed={closed} />
      <AskRow phrase="month-review" month={month} />
      <MonthBudget report={report} />
      {!closed && <Fixes review={review} fixes={fixes} />}
      {closed && review.changes.length > 0 && (
        <Button
          kind="quiet"
          icon={TriangleAlert}
          label="Modifié depuis la clôture"
          onPress={() => openReport(month, 'changes')}
        />
      )}
      <Categories report={report} month={month} />
      <Row
        card
        leading={<Disc icon={Waypoints} color={theme.income} size={40} />}
        title="Répartition"
        onPress={() => openPage(`/money-flow?month=${month}`)}
      />
      {isOn('shared-budget') && <SharedMonth month={month} />}
      <Note review={review} />
      <CloseKey review={review} left={fixes.length} />
    </>
  )
}

/** The month's shared budgets (#562), a row each; nothing without one. */
function SharedMonth({ month }: { month: string }) {
  const shared = useQuery(sharedBudgetsQuery)
  if (sharedBudgetsShown(shared.data).length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Budgets communs</SectionTitle>
      <SharedBudgets month={month} />
    </View>
  )
}

export default function MonthReviewRoute() {
  return (
    <Gated path="/month-review">
      <MonthReview />
    </Gated>
  )
}
