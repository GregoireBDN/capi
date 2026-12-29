import { useModuleOn } from '#/lib/modules'

/**
 * Whether a new expense out of an account can be shared or paid by someone
 * else (#398): only with the shared expenses module on (#982).
 */
export function useShareable(
  editing: boolean,
  kind: string,
  direction: string,
): boolean {
  const on = useModuleOn('shared-expenses')
  return on && !editing && kind === 'expense' && direction === 'out'
}
