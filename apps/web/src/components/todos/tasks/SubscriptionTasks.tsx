import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { describeSchedule, formatDayMonth } from '@capi/shared/recurring'
import { itemNow } from '@capi/shared/todo-run'
import type { RecurringItemDto } from '#/api/types.gen'
import {
  useItemPanels,
  useKeepRenewal,
  useRecurringList,
  useSuggestionReview,
} from '#/components/subscriptions'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskKey, TaskWaiting } from '../TaskCard'
import { LinkTask } from './LinkTask'

const OPEN_PAGE = (
  <LinkTask label="Ouvrir" link={{ to: ROUTES.subscriptions }} />
)

/** « le 7 du mois » → « Le 7 du mois ». */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const amountOf = (item: RecurringItemDto) =>
  formatCents(Math.abs(item.typicalAmountCents))

/** The series the detector found: « Oui » follows it, « Non » never again. */
export function SuggestionTask() {
  const { run, look } = useTaskPlace()
  const list = useRecurringList()
  const review = useSuggestionReview()
  const { onEdit, panels } = useItemPanels(currentDay())
  const items = (list.data ?? []).filter((item) => item.status === 'suggested')
  const item = itemNow(run, items)
  if (!item) return list.isFetching ? <TaskWaiting /> : OPEN_PAGE
  const saving = (status: 'confirmed' | 'dismissed') =>
    review.isPending && review.variables.status === status
  return (
    <TaskCard
      name={item.name}
      onOpen={() => onEdit(item)}
      // On a phone the card has no title: « Oui » answers to this.
      sub={
        look === 'phone'
          ? `Abonnement, ${describeSchedule(item)}`
          : capital(describeSchedule(item))
      }
      figure={amountOf(item)}
      count={items.length}
      items={items}
    >
      <div className="flex w-full gap-[10px]">
        <TaskKey
          loading={saving('confirmed')}
          disabled={review.isPending}
          onClick={() => review.mutate({ item, status: 'confirmed' })}
        >
          Oui
        </TaskKey>
        <TaskKey
          pale
          loading={saving('dismissed')}
          disabled={review.isPending}
          onClick={() => review.mutate({ item, status: 'dismissed' })}
        >
          Non
        </TaskKey>
      </div>
      {panels}
    </TaskCard>
  )
}

/** A prepaid subscription about to renew (#314): kept, or ended. */
export function RenewalTask({ id }: { id: string }) {
  const today = currentDay()
  const list = useRecurringList()
  const keep = useKeepRenewal(today)
  const { onEdit, onEnd, panels } = useItemPanels(today)
  const item = list.data?.find((one) => one.id === id)
  if (!item) return list.isFetching ? <TaskWaiting /> : OPEN_PAGE
  return (
    <TaskCard
      name={item.name}
      onOpen={() => onEdit(item)}
      sub={
        item.renewalDate
          ? `Fini le ${formatDayMonth(item.renewalDate, today)}`
          : undefined
      }
      figure={amountOf(item)}
    >
      <div className="flex w-full gap-[10px]">
        <TaskKey loading={keep.isPending} onClick={() => keep.mutate(item)}>
          Garder
        </TaskKey>
        <TaskKey pale disabled={keep.isPending} onClick={() => onEnd(item)}>
          Résilier
        </TaskKey>
      </div>
      {panels}
    </TaskCard>
  )
}
