import { formatListDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { foundWords } from '@capi/shared/repayment-found'
import { itemNow } from '@capi/shared/todo-run'
import { REVIEW_SEARCH } from '@capi/shared/transaction-search'
import { useQuery } from '@tanstack/react-query'
import type { RepaymentSuggestionDto } from '#/api/types.gen'
import { repaymentSuggestionsQuery, useRepaymentLink } from '#/components/owed'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskKey, TaskWaiting } from '../TaskCard'
import { LinkTask } from './LinkTask'

/** The transfers that look like a repayment (#359, #1038), one at a time. */
export function RepaymentTask() {
  const { run } = useTaskPlace()
  const list = useQuery(repaymentSuggestionsQuery)
  const items = (list.data ?? []).map((suggestion) => ({
    ...suggestion,
    id: suggestion.transactionId,
  }))
  const item = itemNow(run, items)
  if (item) return <RepaymentCard key={item.id} item={item} items={items} />
  if (list.isFetching) return <TaskWaiting />
  return (
    <LinkTask
      label="Ouvrir"
      link={{ to: ROUTES.transactions, search: REVIEW_SEARCH }}
    />
  )
}

function RepaymentCard({
  item,
  items,
}: {
  item: RepaymentSuggestionDto
  items: readonly { id: string }[]
}) {
  const { link, cents } = useRepaymentLink(item)
  const words = foundWords(item)
  const day = formatListDay(item.bookingDate, true)
  return (
    <TaskCard
      name={words.name}
      sub={day}
      figure={formatCents(cents)}
      count={items.length}
      items={items}
    >
      <div className="flex w-full">
        <TaskKey loading={link.isPending} onClick={() => link.mutate()}>
          {words.key}
        </TaskKey>
      </div>
    </TaskCard>
  )
}
