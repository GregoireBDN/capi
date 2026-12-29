import { useMemo } from 'react'
import { accessTokensQuery } from '#/components/access-tokens'
import { grantsQuery } from '#/components/oauth'
import { useModuleQuery } from '#/lib/modules'
import { assistantStates } from '@capi/shared/assistants'
import type { AssistantId } from '@capi/shared/assistants'

/**
 * The assistants connected right now (#1059), read only while the
 * « Assistant IA » module is on: empty while it is off or still loading.
 */
export function useConnectedAssistants(): readonly AssistantId[] {
  return useConnectedOnceRead() ?? NONE
}

const NONE: readonly AssistantId[] = []

/** The same, null until both lists are read: a key that says which waits. */
export function useConnectedOnceRead(): readonly AssistantId[] | null {
  const tokens = useModuleQuery('assistant', accessTokensQuery)
  const grants = useModuleQuery('assistant', grantsQuery)
  return useMemo(() => {
    if (tokens.isPending || grants.isPending) return null
    return assistantStates(tokens.data ?? [], grants.data, new Date())
      .filter((state) => state.connected)
      .map((state) => state.assistant.id)
  }, [tokens, grants])
}
