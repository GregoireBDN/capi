import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { NotebookPen, TriangleAlert } from 'lucide-react-native'
import { View } from 'react-native'
import { currentMonth, isMonth, shiftMonth } from '@capi/shared/calendar'
import { monthSteps } from '@capi/shared/month-steps'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'
import { AskQuestion, useAskable } from '#/assistants/AskRow'
import type { MonthCloseDto } from '#/api/types.gen'
import { Loading } from '#/home/Quiet'
import { SharedBudgets } from '#/home/SharedBudgets'
import { yearOf } from '#/lib/months'
import { sharedBudgetsQuery, useModules } from '#/lib/queries'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { coverageQuery } from '#/operations/queries'
import { CloseKey } from '#/review/CloseKey'
import { Fixes } from '#/review/Fixes'
import { Investments } from '#/review/Investments'
import { MonthBudget } from '#/review/MonthBudget'
import { MonthTop, StatePill } from '#/review/MonthTop'
import { Note } from '#/review/Note'
import { openReport, showMonth, switchReview } from '#/review/open'
import { integrityQuery, monthCloseQuery } from '#/review/queries'
import { Spending } from '#/review/Spending'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { MonthKey } from '#/ui/MonthKey'
import { SectionTitle } from '#/ui/SectionTitle'
import { Pinned } from '#/nav/head-slot'

/** The month; « Toute l’année » in its picker while the year's page is on. */
function ReviewMonth({ month, previous }: { month: string; previous: string }) {
  const today = currentMonth()
  const isOn = useModules()
  const months = useQuery(coverageQuery).data?.months ?? []
  const pick = (next: string) => showMonth(next, previous)
  return (
    <Pinned>
      <MonthKey
        month={month}
        current={today}
        max={today}
        firstYear={yearOf(months.at(0) ?? today)}
        withData={new Set(months)}
        onPick={pick}
        onYear={
          isOn('year-review')
            ? (year) => switchReview(`/year-review?year=${year}`)
            : undefined
        }
      />
    </Pinned>
  )
}

/**
 * « Bilan du mois » (#541, redrawn by #1900, the owner: « faut moins que ça
 * soit extravagant »): what the month set aside and its thick bar, then
 * plain white lists (the spending, the estimated investments), the budget,
 * the note, and last the steps to tick over « Clôturer », or « Rouvrir ».
 * `?month=` is the web's own; without it, the month before this one.
 */
function MonthReview() {
  const params = useLocalSearchParams<{ month?: string }>()
  const previous = shiftMonth(currentMonth(), -1)
  const month = params.month && isMonth(params.month) ? params.month : previous
  const review = useQuery(monthCloseQuery(month))
  // Read with the month, so that its question never pushes the page down.
  useAskable('month-review')
  return (
    <Screen>
      <PageHeader
        title="Bilan"
        icon={NotebookPen}
        back={{ label: 'Menu', href: '/menu' }}
      />
      <ReviewMonth month={month} previous={previous} />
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
  // A step of its own (#427), left to fix once its checks found something.
  const integrity = useQuery(integrityQuery(month))
  const steps = monthSteps(review, integrity, isOn('subscriptions'))
  const report = review.closedReport ?? review.report
  const closed = review.status === 'closed'
  return (
    <>
      <MonthTop
        report={report}
        period={review.period}
        state={closed && <StatePill>Clôturé</StatePill>}
      >
        <AskQuestion phrase="month-review" month={month} />
      </MonthTop>
      {closed && review.changes.length > 0 && (
        <Button
          kind="quiet"
          icon={TriangleAlert}
          label="Modifié depuis la clôture"
          onPress={() => openReport(month, 'changes')}
        />
      )}
      <Spending report={report} />
      <Investments review={review} />
      <MonthBudget report={report} />
      {isOn('shared-budget') && <SharedMonth month={month} />}
      <Note review={review} />
      {closed ? (
        <CloseKey review={review} left={0} />
      ) : (
        <Fixes review={review} steps={steps} />
      )}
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
