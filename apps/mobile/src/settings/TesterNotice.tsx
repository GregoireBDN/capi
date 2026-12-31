import { TESTER_NOTICE } from '@capi/shared/privacy'
import { useState } from 'react'
import { usageControllerRefuse } from '#/api'
import { haptic } from '#/lib/haptics'
import { signedIn, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { forgetUsage } from '#/lib/usage'
import { TileSwitchRow } from '#/ui/TileSwitchRow'
import { toastFailed } from '#/ui/Toast'

/**
 * The row that says no to the counters (#1681), the web page's
 * own: for testers only. Off deletes at once what was counted.
 */
export function TesterNotice() {
  const theme = useTheme()
  const { data: me } = useMe()
  const [asked, setAsked] = useState<boolean>()
  if (!me?.testerSince) return null

  const change = async (counted: boolean) => {
    setAsked(counted)
    try {
      await usageControllerRefuse<true>({ body: { refused: !counted } })
      if (!counted) forgetUsage()
      await signedIn()
    } catch {
      haptic.refused()
      toastFailed('Pas enregistré, réessaie')
    } finally {
      setAsked(undefined)
    }
  }
  return (
    <TileSwitchRow
      glyph="chart-bar"
      color={theme.chart7}
      title={TESTER_NOTICE.switch}
      line={TESTER_NOTICE.detail}
      value={asked ?? !me.usageRefusedAt}
      onChange={(counted) => void change(counted)}
    />
  )
}
