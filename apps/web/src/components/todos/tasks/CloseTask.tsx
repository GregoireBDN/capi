import { formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { monthGap, monthLeft } from '@capi/shared/month-review'
import { useQuery } from '@tanstack/react-query'
import { monthCloseQuery } from '#/components/month-close'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard } from '../TaskCard'
import { OpenKey } from './LinkTask'

/**
 * « Clôturer novembre »: what the month left, then its page, which says
 * what is missing before it is closed for good.
 */
export function CloseTask({ month }: { month: string }) {
  const { look } = useTaskPlace()
  const report = useQuery(monthCloseQuery(month)).data?.report
  const left = report ? monthLeft(report) : null
  const gap = report ? monthGap(report) : null
  const phone = look === 'phone'
  const word = formatMonth(month).replace(/\s\d{4}$/, '')
  return (
    <TaskCard
      name={phone ? word : left?.label}
      sub={
        phone
          ? left?.label
          : gap
            ? `sur ${formatWholeEuros(gap.incomeCents)} reçus`
            : undefined
      }
      // Its place is kept while the month is read.
      figure={left ? formatWholeEuros(left.cents) : '\u00a0'}
      facts={
        gap
          ? [
              { label: 'Reçu', value: formatWholeEuros(gap.incomeCents) },
              { label: 'Dépensé', value: formatWholeEuros(gap.expenseCents) },
            ]
          : []
      }
    >
      <OpenKey
        label="Clôturer"
        link={{ to: ROUTES.monthReview, search: { month } }}
      />
    </TaskCard>
  )
}
