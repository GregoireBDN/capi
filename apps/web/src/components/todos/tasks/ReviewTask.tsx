import { formatListDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { itemNow } from '@capi/shared/todo-run'
import { displayLabel } from '@capi/shared/transaction-labels'
import { REVIEW_SEARCH, toFilters } from '@capi/shared/transaction-search'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { StoreIcon } from 'lucide-react'
import { useState } from 'react'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { captureInboxQuery } from '#/components/capture'
import {
  TransactionEditor,
  transactionListQuery,
  useTransactionActions,
} from '#/components/transactions'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskWaiting } from '../TaskCard'
import { CategoryTiles } from './CategoryTiles'
import { LinkTask } from './LinkTask'

const NOTHING: readonly CategoryDto[] = []

/**
 * « Opérations à classer » one at a time: the merchant, the day, the amount
 * and its likeliest categories. A tap files it and shows the next one; its
 * name opens the whole editor.
 */
export function ReviewTask() {
  const { run } = useTaskPlace()
  const list = useInfiniteQuery(
    transactionListQuery(toFilters(REVIEW_SEARCH), 'date_desc'),
  )
  // A payment captured on the phone is asked by its own task.
  const inbox = useQuery(captureInboxQuery)
  const captured = new Set(inbox.data?.map(({ id }) => id))
  const all = list.data?.pages.flatMap((page) => page.items) ?? []
  const items = inbox.isPending ? [] : all.filter(({ id }) => !captured.has(id))
  const item = itemNow(run, items)
  if (item)
    return (
      <ReviewCard
        key={item.id}
        item={item}
        items={items}
        total={
          (list.data?.pages[0].total ?? all.length) -
          (all.length - items.length)
        }
      />
    )
  if (list.isFetching || inbox.isPending) return <TaskWaiting />
  return (
    <LinkTask
      label="Ouvrir"
      link={{ to: ROUTES.transactions, search: REVIEW_SEARCH }}
    />
  )
}

function ReviewCard({
  item,
  items,
  total,
}: {
  item: TransactionDto
  items: readonly TransactionDto[]
  total: number
}) {
  const categories = useQuery(categoriesQuery).data ?? NOTHING
  const actions = useTransactionActions(categories)
  const [open, setOpen] = useState(false)
  const file = (category: CategoryDto) =>
    void actions.update(
      item,
      // The category it has already: said right.
      category.id === item.categoryId
        ? { needsReview: false }
        : { categoryId: category.id },
      { leaveReview: true },
    )
  return (
    <TaskCard
      lead
      icon={StoreIcon}
      name={displayLabel(item)}
      onOpen={() => setOpen(true)}
      sub={formatListDay(item.bookingDate, true)}
      figure={formatCents(Math.abs(item.amountCents))}
      count={total}
      items={items}
    >
      <CategoryTiles
        label={displayLabel(item)}
        categoryId={item.categoryId}
        moneyIn={item.amountCents > 0}
        disabled={false}
        onPick={file}
      />
      <TransactionEditor
        open={open}
        onOpenChange={setOpen}
        item={item}
        actions={{
          onChange: (changes) =>
            void actions.update(item, changes, {
              leaveReview:
                changes.categoryId != null || changes.needsReview === false,
            }),
          onUpdateManual: (changes) => actions.updateManual(item, changes),
          onSave: (edit) => actions.saveEdit(item, edit),
        }}
      />
    </TaskCard>
  )
}
