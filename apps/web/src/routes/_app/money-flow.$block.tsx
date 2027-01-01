import { FLOW_TITLE } from '@capi/shared/money-flow'
import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute, notFound } from '@tanstack/react-router'
import {
  isBlockKey,
  MoneyFlowBlockPage,
  useFlowMonth,
  validateFlowSearch,
} from '#/components/money-flow'

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch(validateFlowSearch)

export const Route = createFileRoute('/_app/money-flow/$block')({
  validateSearch,
  beforeLoad: ({ params }) => {
    if (!isBlockKey(params.block)) throw notFound()
  },
  head: () => ({ meta: [{ title: `${FLOW_TITLE} · Capi` }] }),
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
