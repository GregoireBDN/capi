import { currentDay } from '@capi/shared/calendar'
import { waitingLine } from '@capi/shared/document-filing'
import { stepsLeft } from '@capi/shared/next-steps'
import type { TodoLine } from '@capi/shared/todos'
import { NEXT } from '#/statements/open-steps'
import { useSteps } from '#/statements/queue'
import { FILING } from './leave'
import { useProgress } from './progress'
import { cameAt, useGathered } from './shared-files'

interface Waiting {
  line: TodoLine
  to: typeof FILING | typeof NEXT
}

/**
 * The documents left in « Ranger » (#1640), then those left in « La suite »
 * (#1648): lines of « À faire » and as many on its count. They wait on this
 * phone alone: the API knows nothing of them.
 */
export function useWaitingDocuments(): Waiting[] {
  const files = useGathered()
  const { stage } = useProgress()
  const next = stepsLeft(useSteps())
  const last = files.at(-1)
  const filing =
    stage === 'filing' && last
      ? waitingLine(files.length, currentDay(cameAt(last)), currentDay())
      : null
  return [
    ...(filing ? [{ line: filing, to: FILING } as const] : []),
    ...(next ? [{ line: next, to: NEXT } as const] : []),
  ]
}
