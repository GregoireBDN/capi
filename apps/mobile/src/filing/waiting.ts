import { currentDay } from '@capi/shared/calendar'
import { waitingLine } from '@capi/shared/document-filing'
import type { TodoLine } from '@capi/shared/todos'
import { useProgress } from './progress'
import { cameAt, useGathered } from './shared-files'

/**
 * The documents left in « Ranger » (#1640), a line of « À faire » and one
 * more on its count. They wait on this phone alone: the API knows nothing
 * of them.
 */
export function useWaitingDocuments(): TodoLine | null {
  const files = useGathered()
  const last = files.at(-1)
  if (useProgress().stage !== 'filing' || !last) return null
  return waitingLine(files.length, currentDay(cameAt(last)), currentDay())
}
