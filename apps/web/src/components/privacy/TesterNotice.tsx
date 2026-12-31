import { useState } from 'react'
import { TESTER_NOTICE } from '@capi/shared/privacy'
import { usageControllerRefuse } from '#/api'
import { SettingsSwitchRow } from '#/components/settings'
import { useAuth } from '#/lib/auth-context'
import { toast } from '#/lib/toast'
import { forgetUsage } from '#/lib/usage'

/**
 * The row that says no to the counters (#1523): in Réglages ›
 * Confidentialité, for testers only. Off deletes at once what was counted.
 */
export function TesterNotice() {
  const { user, refresh } = useAuth()
  const [asked, setAsked] = useState<boolean>()
  if (!user?.testerSince) return null

  const change = async (counted: boolean) => {
    setAsked(counted)
    const { error } = await usageControllerRefuse({
      body: { refused: !counted },
      throwOnError: false,
    })
    if (error) {
      toast.error('Pas enregistré')
    } else {
      if (!counted) forgetUsage()
      await refresh()
    }
    setAsked(undefined)
  }

  return (
    <SettingsSwitchRow
      tile={{ glyph: 'chart-bar', tone: 'violet' }}
      title={TESTER_NOTICE.switch}
      state={TESTER_NOTICE.detail}
      checked={asked ?? !user.usageRefusedAt}
      onCheckedChange={(counted) => void change(counted)}
    />
  )
}
