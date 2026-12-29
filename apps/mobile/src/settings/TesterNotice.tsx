import { TESTER_NOTICE } from '@capi/shared/privacy'
import { ChartNoAxesColumn } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { usageControllerRefuse } from '#/api'
import { haptic } from '#/lib/haptics'
import { signedIn, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { forgetUsage } from '#/lib/usage'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { Toggle } from '#/ui/Toggle'
import { SettingsSection } from './SettingsRows'

/**
 * What the counters say of a tester, and saying no (#1681), the web page's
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
    <SettingsSection title={TESTER_NOTICE.title}>
      <Card
        style={{
          padding: 16,
          gap: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={ChartNoAxesColumn} color={theme.primary} />
        <View style={{ flex: 1, gap: 2 }}>
          <T weight={500}>{TESTER_NOTICE.switch}</T>
          <T size={16} color={theme.muted}>
            {TESTER_NOTICE.detail}
          </T>
        </View>
        <Toggle
          label={TESTER_NOTICE.switch}
          value={asked ?? !me.usageRefusedAt}
          onChange={(counted) => void change(counted)}
        />
      </Card>
    </SettingsSection>
  )
}
