import { currentDay } from '@capi/shared/calendar'
import { foundDay, foundFacts } from '@capi/shared/dividend-found'
import { formatCents } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { itemNow } from '@capi/shared/todo-run'
import { useState } from 'react'
import {
  FoundDividendSheet,
  TitleBadge,
  useFoundDividends,
  useNotReceived,
} from '#/components/positions'
import type { FoundDividend } from '#/components/positions'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskKey, TaskWaiting } from '../TaskCard'
import { LinkTask } from './LinkTask'

/**
 * The dividends of the titles held (#1658), one at a time: « Reçu » opens the
 * panel already filled in, where the amount is corrected after tax, « Pas
 * reçu » is remembered. Until then they count nowhere.
 */
export function DividendTask() {
  const { run } = useTaskPlace()
  const list = useFoundDividends()
  const refuse = useNotReceived()
  const items = list.data ?? []
  const item = itemNow(run, items)
  // Kept while the panel closes: the next one is already on the card.
  const [opened, setOpened] = useState<FoundDividend | null>(null)
  const [open, setOpen] = useState(false)
  if (!item)
    return list.isFetching ? (
      <TaskWaiting />
    ) : (
      <LinkTask label="Ouvrir" link={{ to: ROUTES.accounts }} />
    )
  return (
    <TaskCard
      badge={
        <TitleBadge
          title={{ isin: item.isin, name: item.securityName }}
          size="fill"
          className="size-[64px] rounded-full"
        />
      }
      name={shortName(item.securityName)}
      sub={foundDay(item, currentDay())}
      figure={
        item.amountCents === null ? undefined : formatCents(item.amountCents)
      }
      facts={foundFacts(item, items)}
      count={items.length}
      items={items}
    >
      <div className="flex w-full gap-[10px]">
        <TaskKey
          disabled={refuse.isPending}
          onClick={() => {
            setOpened(item)
            setOpen(true)
          }}
        >
          Reçu
        </TaskKey>
        <TaskKey
          pale
          loading={refuse.isPending}
          onClick={() => refuse.mutate(item)}
        >
          Pas reçu
        </TaskKey>
      </div>
      {opened && (
        <FoundDividendSheet
          key={opened.id}
          found={opened}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </TaskCard>
  )
}
