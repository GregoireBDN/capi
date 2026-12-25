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
export function useConnectedAssistants(): AssistantId[] {
  const tokens = useModuleQuery('assistant', accessTokensQuery)
  const grants = useModuleQuery('assistant', grantsQuery)
  return useMemo(() => {
    if (!tokens.data) return []
    return assistantStates(tokens.data, grants.data, new Date())
      .filter((state) => state.connected)
      .map((state) => state.assistant.id)
  }, [tokens.data, grants.data])
}
