import { createFileRoute, notFound } from '@tanstack/react-router'
import { isBlockKey } from '#/components/money-flow/blocks'
import { MoneyFlowBlockPage } from '#/components/money-flow/MoneyFlowBlockPage'
import {
  useFlowMonth,
  validateFlowSearch,
} from '#/components/money-flow/search'

export const Route = createFileRoute('/_app/money-flow/$block')({
  staticData: { monthBar: true },
  validateSearch: validateFlowSearch,
  beforeLoad: ({ params }) => {
    if (!isBlockKey(params.block)) throw notFound()
  },
  head: () => ({ meta: [{ title: "Où va l'argent · Capi" }] }),
  component: MoneyFlowBlockRoute,
})

function MoneyFlowBlockRoute() {
  const { block } = Route.useParams()
  const { month, onMonthChange } = useFlowMonth(
    Route.useSearch().month,
    Route.useNavigate(),
  )
  if (!isBlockKey(block)) return null
  return (
    <MoneyFlowBlockPage
      block={block}
      month={month}
      onMonthChange={onMonthChange}
    />
  )
}
