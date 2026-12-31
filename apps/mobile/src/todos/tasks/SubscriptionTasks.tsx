import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { describeSchedule, formatDayMonth } from '@capi/shared/recurring'
import { confirmedMessage } from '@capi/shared/recurring-page'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { itemsQuery, updateItem } from '#/subscriptions/queries'
import { TaskCard, TaskKey, TaskKeys, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { useRun } from '../use-run'
import { LinkTask } from './LinkTask'

const amountOf = (item: RecurringItemDto) =>
  formatCents(Math.abs(item.typicalAmountCents))

const open = (id: string, on?: 'decision') =>
  router.push({ pathname: '/abonnement', params: on ? { id, on } : { id } })

/** The series the detector found: « Oui » follows it, « Non » never again. */
export function SuggestionTask() {
  const { run } = useTaskPlace()
  const list = useQuery(itemsQuery)
  const items = (list.data ?? []).filter((item) => item.status === 'suggested')
  const item = itemNow(run, items)
  const { busy, run: save } = useRun<'confirmed' | 'dismissed'>()
  if (!item)
    return list.isFetching ? (
      <TaskWaiting />
    ) : (
      <LinkTask label="Ouvrir" to="/subscriptions" />
    )
  const decide = (status: 'confirmed' | 'dismissed') =>
    void save(status, async () => {
      const saved = await updateItem(item.id, { status })
      return {
        text:
          status === 'confirmed'
            ? confirmedMessage(saved)
            : `Ignoré · ${saved.name}`,
        undo: () => updateItem(item.id, { status: 'suggested' }),
      }
    })
  return (
    <TaskCard
      name={item.name}
      onOpen={() => open(item.id)}
      sub={`Abonnement, ${describeSchedule(item)}`}
      figure={amountOf(item)}
      count={items.length}
      items={items}
    >
      <TaskKeys>
        <TaskKey
          label="Oui"
          busy={busy === 'confirmed'}
          onPress={() => decide('confirmed')}
        />
        <TaskKey
          soft
          label="Non"
          busy={busy === 'dismissed'}
          onPress={() => decide('dismissed')}
        />
      </TaskKeys>
    </TaskCard>
  )
}

/** A prepaid subscription about to renew (#314): kept, or ended. */
export function RenewalTask({ id }: { id: string }) {
  const today = currentDay()
  const list = useQuery(itemsQuery)
  const { busy, run } = useRun()
  const item = list.data?.find((one) => one.id === id)
  if (!item)
    return list.isFetching ? (
      <TaskWaiting />
    ) : (
      <LinkTask label="Ouvrir" to="/subscriptions" />
    )
  const keep = () =>
    void run('save', async () => {
      const saved = await updateItem(id, { keepRenewal: true })
      return {
        text: `Abonnement gardé · ${saved.name}`,
        undo: () => updateItem(id, { keepRenewal: false }),
      }
    })
  return (
    <TaskCard
      name={item.name}
      onOpen={() => open(id)}
      sub={
        item.renewalDate
          ? `Fini le ${formatDayMonth(item.renewalDate, today)}`
          : undefined
      }
      figure={amountOf(item)}
    >
      <TaskKeys>
        <TaskKey label="Garder" busy={busy !== null} onPress={keep} />
        <TaskKey
          soft
          label="Résilier"
          disabled={busy !== null}
          onPress={() => {
            haptic.open()
            open(id, 'decision')
          }}
        />
      </TaskKeys>
    </TaskCard>
  )
}
