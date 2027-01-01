import { currentDay, formatListDay } from '@capi/shared/calendar'
import {
  captureKinds,
  cardAccounts,
  foreignAmount,
  isMoneyIn,
} from '@capi/shared/captures'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { itemNow } from '@capi/shared/todo-run'
import { ConfirmDialog } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import {
  AccountChoice,
  captureInboxQuery,
  CaptureSheet,
  useCaptureFiling,
} from '#/components/capture'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskKey, TaskWaiting } from '../TaskCard'
import { CategoryTiles } from './CategoryTiles'
import { LinkTask } from './LinkTask'

/** The payments the phone captured (#1017), one at a time. */
export function CaptureTask() {
  const { run } = useTaskPlace()
  const inbox = useQuery(captureInboxQuery)
  const lines = inbox.data ?? []
  const line = itemNow(run, lines)
  if (line?.doubt)
    return <DeclinedCard key={line.id} line={line} lines={lines} />
  if (line) return <CaptureCard key={line.id} line={line} lines={lines} />
  if (inbox.isFetching) return <TaskWaiting />
  return <LinkTask label="Ouvrir" link={{ to: ROUTES.toConfirm }} />
}

/** One maybe declined (#1865): kept or deleted, before it is filed. */
function DeclinedCard({
  line,
  lines,
}: {
  line: CaptureInboxLineDto
  lines: readonly CaptureInboxLineDto[]
}) {
  const { keep, busy, askDelete, deleting } = useCaptureFiling(() => {})
  return (
    <TaskCard
      name={line.merchant}
      sub={`Peut-être refusé · ${formatShortDay(line.day, currentDay().slice(0, 4))}`}
      figure={foreignAmount(line) ?? formatCents(Math.abs(line.amountCents))}
      count={lines.length}
      items={lines}
    >
      <div className="flex w-full gap-2.5">
        <TaskKey
          disabled={busy}
          loading={keep.isPending}
          onClick={() => keep.mutate(line)}
        >
          Garder
        </TaskKey>
        <TaskKey pale disabled={busy} onClick={() => askDelete(line)}>
          Supprimer
        </TaskKey>
      </div>
      <ConfirmDialog {...deleting} />
    </TaskCard>
  )
}

function CaptureCard({
  line,
  lines,
}: {
  line: CaptureInboxLineDto
  lines: readonly CaptureInboxLineDto[]
}) {
  const [opened, setOpened] = useState(false)
  const [accountId, setAccountId] = useState(line.accountId)
  const categories = useQuery(categoriesQuery).data ?? []
  const accounts = cardAccounts(useQuery(accountsQuery).data ?? [])
  const { file, busy, askDelete, deleting } = useCaptureFiling(() =>
    setOpened(false),
  )
  // A card seen for the first time: which account it pays from (#1018).
  const newCard = line.newCard ? line.card : null
  return (
    <TaskCard
      name={line.merchant}
      // Its panel: « Toujours », the bin.
      onOpen={() => setOpened(true)}
      sub={formatListDay(line.day, true)}
      figure={foreignAmount(line) ?? formatCents(Math.abs(line.amountCents))}
      count={lines.length}
      items={lines}
    >
      {newCard !== null && (
        <div className="w-full min-w-0 space-y-2">
          <p className="truncate text-[16px] font-semibold">
            {newCard}{' '}
            <span className="text-muted-foreground font-normal">
              paie depuis
            </span>
          </p>
          <AccountChoice
            label={`Compte de la carte ${newCard}`}
            accounts={accounts}
            value={accountId}
            onChange={setAccountId}
            disabled={busy}
          />
        </div>
      )}
      <CategoryTiles
        label={line.merchant}
        categoryId={line.categoryId}
        moneyIn={isMoneyIn(line)}
        kinds={captureKinds(line)}
        disabled={busy}
        onPick={(category) =>
          file.mutate({
            line,
            category,
            always: false,
            ...(newCard !== null && accountId ? { accountId } : {}),
          })
        }
      />
      <CaptureSheet
        line={opened ? line : null}
        categories={categories}
        accounts={accounts}
        year={currentDay().slice(0, 4)}
        busy={busy}
        onClose={() => setOpened(false)}
        onConfirm={(filing) => file.mutate(filing)}
        onDelete={askDelete}
      />
      <ConfirmDialog {...deleting} />
    </TaskCard>
  )
}
