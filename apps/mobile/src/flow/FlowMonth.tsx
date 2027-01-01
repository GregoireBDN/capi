import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { currentMonth, isMonth, shiftMonth } from '@capi/shared/calendar'
import { yearOf } from '#/lib/months'
import { coverageQuery } from '#/operations/queries'
import { showMonth } from '#/review/open'
import { MonthKey } from '#/ui/MonthKey'
import { Pinned } from '#/nav/head-slot'

/** `?month=`, the web's own; without it the month before this one, as Bilans. */
export function useFlowMonth() {
  const params = useLocalSearchParams<{ month?: string }>()
  const previous = shiftMonth(currentMonth(), -1)
  return {
    month: params.month && isMonth(params.month) ? params.month : previous,
    previous,
  }
}

/** The month under the page's title. */
export function FlowMonth({
  month,
  previous,
}: {
  month: string
  previous: string
}) {
  const today = currentMonth()
  const coverage = useQuery(coverageQuery).data
  const months = coverage?.months ?? []
  const pick = (next: string) => showMonth(next, previous)
  return (
    <Pinned>
      <MonthKey
        month={month}
        current={today}
        max={today}
        firstYear={yearOf(months.at(0) ?? today)}
        withData={new Set(months)}
        dataMonth={coverage?.defaultMonth}
        onPick={pick}
      />
    </Pinned>
  )
}
