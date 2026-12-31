import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { TaskCard, TaskKey, TaskKeys } from '../TaskCard'

/** « À revoir »: the operations to review, every date. */
export const REVIEW = '/transactions?review=true&month=all'

/** A task done on its own page: what it is, and the key that opens it. */
export function LinkTask({
  sub,
  label,
  to,
}: {
  sub?: string
  label: string
  to: string
}) {
  return (
    <TaskCard sub={sub}>
      <OpenKey label={label} to={to} />
    </TaskCard>
  )
}

export function OpenKey({ label, to }: { label: string; to: string }) {
  return (
    <TaskKeys>
      <TaskKey
        label={label}
        onPress={() => {
          haptic.open()
          router.push(to)
        }}
      />
    </TaskKeys>
  )
}
