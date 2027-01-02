import { currentDay } from '@capi/shared/calendar'
import { foundDay, foundFacts } from '@capi/shared/dividend-found'
import { formatCents } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import { openFoundDividend } from '#/investments/open'
import {
  foundDividendsQuery,
  refuseDividend,
  takeRefusalBack,
} from '#/investments/queries'
import { TitleBadge } from '#/investments/TitleBadge'
import { TaskCard, TaskKey, TaskKeys, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { useRun } from '../use-run'
import { LinkTask } from './LinkTask'

/**
 * The dividends of the titles held (#1658), one at a time: « Reçu » opens the
 * panel already filled in, where the amount is corrected after tax, « Pas
 * reçu » is remembered. Until then they count nowhere.
 */
export function DividendTask() {
  const { run } = useTaskPlace()
  const list = useQuery(foundDividendsQuery)
  const { busy, run: save } = useRun()
  const items = list.data ?? []
  const item = itemNow(run, items)
  if (!item)
    return list.isFetching ? (
      <TaskWaiting />
    ) : (
      <LinkTask label="Ouvrir" to="/accounts" />
    )
  const name = shortName(item.securityName)
  const refuse = () =>
    void save('save', async () => {
      await refuseDividend(item)
      return {
        text: `Pas reçu · ${name}`,
        undo: () => takeRefusalBack(item),
      }
    })
  return (
    <TaskCard
      badge={
        <TitleBadge
          title={{ isin: item.isin, name: item.securityName }}
          size={68}
          round
        />
      }
      name={name}
      sub={foundDay(item, currentDay())}
      figure={
        item.amountCents === null ? undefined : formatCents(item.amountCents)
      }
      facts={foundFacts(item, items)}
      count={items.length}
      items={items}
    >
      <TaskKeys>
        <TaskKey
          label="Reçu"
          disabled={busy !== null}
          onPress={() => openFoundDividend(item)}
        />
        <TaskKey soft label="Pas reçu" busy={busy !== null} onPress={refuse} />
      </TaskKeys>
    </TaskCard>
  )
}
