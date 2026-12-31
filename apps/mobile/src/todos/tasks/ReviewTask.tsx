import { formatListDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { itemNow } from '@capi/shared/todo-run'
import { displayLabel } from '@capi/shared/transaction-labels'
import { REVIEW_SEARCH, toFilters } from '@capi/shared/transaction-search'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Store } from 'lucide-react-native'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { captureInboxQuery } from '#/capture/queries'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { changeOperation, operationsQuery } from '#/operations/queries'
import { refused } from '#/operations/row-actions'
import { toast } from '#/ui/Toast'
import { TaskCard, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { CategoryTiles } from './CategoryTiles'
import { LinkTask, REVIEW } from './LinkTask'

/**
 * « Opérations à classer » one at a time: the merchant, the day, the amount
 * and its likeliest categories. A tap files it and shows the next one; its
 * name opens the whole panel.
 */
export function ReviewTask() {
  const { run } = useTaskPlace()
  const list = useInfiniteQuery(
    operationsQuery(toFilters(REVIEW_SEARCH), 'date_desc'),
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
        item={item}
        items={items}
        total={
          (list.data?.pages[0].total ?? all.length) -
          (all.length - items.length)
        }
      />
    )
  if (list.isFetching || inbox.isPending) return <TaskWaiting />
  return <LinkTask label="Ouvrir" to={REVIEW} />
}

/** Files it: it leaves the list at once, « Annuler » brings it back. */
function file(
  item: TransactionDto,
  category: CategoryDto,
  categories: readonly CategoryDto[],
) {
  // The category it has already: said right.
  const same = category.id === item.categoryId
  const back = () =>
    changeOperation({
      item,
      changes: { categoryId: item.categoryId, needsReview: true },
      categories,
    }).catch(refused)
  changeOperation({
    item,
    changes: same ? { needsReview: false } : { categoryId: category.id },
    categories,
    leave: true,
  })
    .then(() => {
      haptic.done()
      toast({
        text: `Classée dans ${category.name}`,
        detail: displayLabel(item),
        action: {
          label: 'Annuler',
          run: () => {
            haptic.key()
            void back()
          },
        },
      })
    })
    .catch(refused)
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
  const categories = useQuery(categoriesQuery).data ?? []
  const open = (on?: 'category') =>
    router.push({
      pathname: '/operation',
      params: on ? { id: item.id, on } : { id: item.id },
    })
  return (
    <TaskCard
      icon={Store}
      name={displayLabel(item)}
      onOpen={() => open()}
      sub={formatListDay(item.bookingDate, true)}
      figure={formatCents(Math.abs(item.amountCents))}
      count={total}
      items={items}
    >
      <CategoryTiles
        label={displayLabel(item)}
        categoryId={item.categoryId}
        moneyIn={item.amountCents > 0}
        onPick={(category) => file(item, category, categories)}
        onOther={() => open('category')}
      />
    </TaskCard>
  )
}
