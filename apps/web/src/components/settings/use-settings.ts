import { securityState } from '@capi/shared/security'
import {
  modulesValue,
  pushValue,
  securityValue,
  settingBlocks,
  THEME_WORDS,
} from '@capi/shared/settings-list'
import type {
  SettingBlock,
  SettingId,
  SettingValue,
} from '@capi/shared/settings-list'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { UserDto } from '#/api/types.gen'
import { dataKeyQuery } from '#/components/data-key'
import { isAdminAccount } from '#/lib/admin-account'
import { useModuleOn, useModuleStates } from '#/lib/modules'
import { readPushState } from '#/lib/pwa/push'
import { useTheme } from '#/lib/use-theme'

/** The blocks of Réglages this user has, in this browser. */
export function useSettingBlocks(user: Pick<UserDto, 'role'>): SettingBlock[] {
  const fuel = useModuleOn('fuel')
  // One way to the assistants: the Menu's page while it is there (#1780).
  const assistants = useModuleOn('assistant')
  const hidden: SettingId[] = []
  if (!fuel) hidden.push('cars')
  if (assistants) hidden.push('tools')
  return settingBlocks({ admin: isAdminAccount(user), hidden })
}

/** Whether Sécurité has something to do: the code to keep, the data to open. */
export function useSecurityValue(): SettingValue | undefined {
  const dataKey = useQuery(dataKeyQuery).data
  return securityValue(dataKey && securityState(dataKey))
}

/** What is set now, on the right of the rows that have something to say. */
export function useSettingValues(): Partial<Record<SettingId, SettingValue>> {
  const { mode } = useTheme()
  const states = useModuleStates()
  const security = useSecurityValue()
  const [push, setPush] = useState<string>()
  useEffect(() => {
    void readPushState().then(({ state }) => setPush(state))
  }, [])
  return {
    security,
    notifications: pushValue(push),
    appearance: { words: THEME_WORDS[mode] },
    modules: modulesValue(states),
  }
}
