import { FLOW_TITLE } from '@capi/shared/money-flow'
import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import {
  MoneyFlowPage,
  useFlowMonth,
  validateFlowSearch,
} from '#/components/money-flow'

export const Route = createFileRoute('/_app/money-flow/')({
  // Its month is in the app header (#401).
  validateSearch: checkedSearch(validateFlowSearch),
  head: () => ({ meta: [{ title: `${FLOW_TITLE} · Capi` }] }),
  component: MoneyFlowRoute,
})

function MoneyFlowRoute() {
  const { month, onMonthChange } = useFlowMonth(
    Route.useSearch().month,
    Route.useNavigate(),
  )
  return <MoneyFlowPage month={month} onMonthChange={onMonthChange} />
}
