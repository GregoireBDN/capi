import type { AssistantId } from '@capi/shared/assistants'
import { useMemo } from 'react'
import { useAccesses } from './use-accesses'

/** The assistants connected right now; null until they are read. */
export function useConnected(): readonly AssistantId[] | null {
  const { states, reading } = useAccesses()
  return useMemo(
    () =>
      reading
        ? null
        : states.flatMap(({ connected, assistant }) =>
            connected ? [assistant.id] : [],
          ),
    [reading, states],
  )
}
