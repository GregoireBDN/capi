import { formatListDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import {
  chargesPaid,
  foundCents,
  foundWords,
} from '@capi/shared/repayment-found'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import type { RepaymentSuggestionDto } from '#/api/types.gen'
import { refreshAll } from '#/lib/queries'
import {
  linkAdvance,
  linkRepayment,
  repaymentsFoundQuery,
  unlinkAdvance,
  unlinkPayment,
} from '#/owed/queries'
import { TaskCard, TaskKey, TaskKeys, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { useRun } from '../use-run'
import type { Done } from '../use-run'
import { LinkTask, REVIEW } from './LinkTask'

/** What a transfer pays: what is owed (#359), or charges to come (#1038). */
async function pay(found: RepaymentSuggestionDto): Promise<Done> {
  const { transactionId, links, charges } = found
  const { said } = foundWords(found)
  if (charges.length > 0) {
    const { linkedCents, advances } = await linkAdvance({
      transactionId,
      items: chargesPaid(charges),
    })
    return {
      text: said(linkedCents),
      undo: () => Promise.all(advances.map(({ id }) => unlinkAdvance(id))),
    }
  }
  const { linkedCents, payments } = await linkRepayment({
    transactionId,
    items: links,
  })
  return {
    text: said(linkedCents),
    undo: () => Promise.all(payments.map(({ id }) => unlinkPayment(id))),
  }
}

/** The transfers that look like a repayment (#359, #1038), one at a time. */
export function RepaymentTask() {
  const { run } = useTaskPlace()
  const list = useQuery(repaymentsFoundQuery)
  const items = (list.data ?? []).map((found) => ({
    ...found,
    id: found.transactionId,
  }))
  const item = itemNow(run, items)
  if (item) return <RepaymentCard key={item.id} item={item} items={items} />
  if (list.isFetching) return <TaskWaiting />
  return <LinkTask label="Ouvrir" to={REVIEW} />
}

function RepaymentCard({
  item,
  items,
}: {
  item: RepaymentSuggestionDto
  items: readonly { id: string }[]
}) {
  const { busy, run } = useRun()
  const words = foundWords(item)
  const link = () =>
    void run('save', async () => {
      const { text, undo } = await pay(item)
      void refreshAll()
      return { text, undo: () => undo!().then(refreshAll) }
    })
  return (
    <TaskCard
      name={words.name}
      sub={formatListDay(item.bookingDate, true)}
      figure={formatCents(foundCents(item))}
      count={items.length}
      items={items}
    >
      <TaskKeys>
        <TaskKey label={words.key} busy={busy !== null} onPress={link} />
      </TaskKeys>
    </TaskCard>
  )
}
