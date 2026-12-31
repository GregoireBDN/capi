import { formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { monthGap, monthLeft } from '@capi/shared/month-review'
import { useQuery } from '@tanstack/react-query'
import { monthCloseQuery } from '#/review/queries'
import { TaskCard } from '../TaskCard'
import { OpenKey } from './LinkTask'

/**
 * « Clôturer novembre »: what the month left, then its page, which says
 * what is missing before it is closed for good.
 */
export function CloseTask({ month }: { month: string }) {
  const report = useQuery(monthCloseQuery(month)).data?.report
  const left = report ? monthLeft(report) : null
  const gap = report ? monthGap(report) : null
  return (
    <TaskCard
      name={formatMonth(month).replace(/\s\d{4}$/, '')}
      sub={left?.label}
      // Its place is kept while the month is read.
      figure={left ? formatWholeEuros(left.cents) : ' '}
      facts={
        gap
          ? [
              { label: 'Reçu', value: formatWholeEuros(gap.incomeCents) },
              { label: 'Dépensé', value: formatWholeEuros(gap.expenseCents) },
            ]
          : []
      }
    >
      <OpenKey label="Clôturer" to={`/month-review?month=${month}`} />
    </TaskCard>
  )
}
