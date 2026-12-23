import { useModuleOn } from '#/lib/modules'
import { onOfflinePage } from '#/lib/network-error'

/**
 * Whether a new expense out of an account can be shared or paid by someone
 * else (#398): only with the shared expenses module on (#982) and the server
 * within reach (#1295).
 */
export function useShareable(
  editing: boolean,
  kind: string,
  direction: string,
): boolean {
  const on = useModuleOn('shared-expenses')
  return (
    on &&
    !onOfflinePage() &&
    !editing &&
    kind === 'expense' &&
    direction === 'out'
  )
}
