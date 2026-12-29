import { SKILL_VERSION } from '@capi/shared'
import { mergeAccesses } from '@capi/shared/accesses'
import { assistantStates, skillStateOf } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { accessKeysQuery, connectedAppsQuery } from './queries'

/**
 * Everything that can read the accounts: the keys and the connected apps in
 * one list, each assistant's state, and the Skill Claude holds.
 */
export function useAccesses() {
  const keys = useQuery(accessKeysQuery)
  const apps = useQuery(connectedAppsQuery)
  return useMemo(() => {
    const now = new Date()
    const tokens = keys.data ?? []
    return {
      keys,
      reading: keys.isPending || apps.isPending,
      now,
      /** Off on this server: no connector to offer. */
      remoteOn: apps.data != null,
      accesses: mergeAccesses(tokens, apps.data, now),
      states: assistantStates(tokens, apps.data, now),
      skill: skillStateOf({ tokens, grants: apps.data }, SKILL_VERSION, now),
    }
  }, [keys, apps.data, apps.isPending])
}
