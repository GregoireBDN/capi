import { createFileRoute } from '@tanstack/react-router'
import { MoneyFlowPage } from '#/components/money-flow/MoneyFlowPage'
import {
  useFlowMonth,
  validateFlowSearch,
} from '#/components/money-flow/search'

export const Route = createFileRoute('/_app/money-flow/')({
  // Its month is in the app header (#401).
  staticData: { monthBar: true },
  validateSearch: validateFlowSearch,
  head: () => ({ meta: [{ title: "Où va l'argent · Capi" }] }),
  component: MoneyFlowRoute,
})

function MoneyFlowRoute() {
  const { month, onMonthChange } = useFlowMonth(
    Route.useSearch().month,
    Route.useNavigate(),
  )
  return <MoneyFlowPage month={month} onMonthChange={onMonthChange} />
}
