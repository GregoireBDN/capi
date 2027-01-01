import { currentDay, formatListDay } from '@capi/shared/calendar'
import { foreignAmount, isMoneyIn } from '@capi/shared/captures'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import { captureInboxQuery, fileCapture } from '#/capture/queries'
import { haptic } from '#/lib/haptics'
import { TaskCard, TaskKey, TaskKeys, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { useDeclined } from '../use-declined'
import { useRun } from '../use-run'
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
  return <LinkTask label="Ouvrir" to="/to-confirm" />
}

/** One maybe declined (#1865): kept or deleted, before it is filed. */
function DeclinedCard({
  line,
  lines,
}: {
  line: CaptureInboxLineDto
  lines: readonly CaptureInboxLineDto[]
}) {
  const { busy, keep, remove } = useDeclined()
  return (
    <TaskCard
      name={line.merchant}
      sub={`Peut-être refusé · ${formatShortDay(line.day, currentDay().slice(0, 4))}`}
      figure={foreignAmount(line) ?? formatCents(Math.abs(line.amountCents))}
      count={lines.length}
      items={lines}
    >
      <TaskKeys>
        <TaskKey
          label="Garder"
          busy={busy === 'keep'}
          disabled={busy !== null}
          onPress={() => keep(line)}
        />
        <TaskKey
          label="Supprimer"
          soft
          busy={busy === 'delete'}
          disabled={busy !== null}
          onPress={() => remove(line)}
        />
      </TaskKeys>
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
  const { busy, run } = useRun()
  // Its panel: every category, « Toujours », the bin.
  const open = () =>
    router.push({ pathname: '/confirmer', params: { id: line.id } })
  const file = (category: CategoryDto) =>
    void run('save', async () => {
      await fileCapture({
        id: line.id,
        merchant: line.merchant,
        categoryId: category.id,
        always: false,
      })
      return { text: `Classé dans ${category.name}` }
    })
  return (
    <TaskCard
      name={line.merchant}
      onOpen={open}
      sub={formatListDay(line.day, true)}
      figure={foreignAmount(line) ?? formatCents(Math.abs(line.amountCents))}
      count={lines.length}
      items={lines}
    >
      {line.newCard && line.card !== null ? (
        // A card seen for the first time: its panel asks which account (#1018).
        <TaskKeys>
          <TaskKey
            label="Choisir le compte"
            onPress={() => {
              haptic.open()
              open()
            }}
          />
        </TaskKeys>
      ) : (
        <CategoryTiles
          label={line.merchant}
          categoryId={line.categoryId}
          moneyIn={isMoneyIn(line)}
          disabled={busy !== null}
          onPick={file}
          onOther={open}
        />
      )}
    </TaskCard>
  )
}
