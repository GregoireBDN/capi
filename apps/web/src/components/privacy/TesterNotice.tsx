import { ChartNoAxesColumnIcon } from 'lucide-react'
import { useState } from 'react'
import { TESTER_NOTICE } from '@capi/shared/privacy'
import { usageControllerRefuse } from '#/api'
import { SettingsGroup, SettingsSwitchRow } from '#/components/settings'
import { useAuth } from '#/lib/auth-context'
import { toast } from '#/lib/toast'
import { forgetUsage } from '#/lib/usage'

/**
 * What the counters say of a tester, and saying no (#1523): in Réglages ›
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
    <SettingsGroup title={TESTER_NOTICE.title}>
      <SettingsSwitchRow
        icon={ChartNoAxesColumnIcon}
        tone="info"
        title={TESTER_NOTICE.switch}
        state={TESTER_NOTICE.detail}
        checked={asked ?? !user.usageRefusedAt}
        onCheckedChange={(counted) => void change(counted)}
      />
    </SettingsGroup>
  )
}
