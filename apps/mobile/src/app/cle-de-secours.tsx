import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { dataKeyQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { BlueContext } from '#/welcome/ink'
import { KeyStep } from '#/welcome/KeyStep'
import { Screen } from '#/welcome/Stage'

/**
 * « Code anti-oubli » (ADR 0011 B1, #745) from Réglages › Sécurité: the
 * one key that opens the encrypted data when the password is forgotten.
 * The welcome's own last screen, alone and in its blue, with a way back
 * (the owner, 2026-12-31: a panel over the app was « pas ouf » and « trop
 * haut », the code is asked at sign-up only). Whoever skipped it there
 * makes it here, and a kept one is replaced here; Capi never opens this
 * by itself. The key is held only in this screen's state, never stored.
 */
export default function RecoveryKeyScreen() {
  const theme = useTheme()
  const dataKey = useQuery(dataKeyQuery).data
  // Read once: the code just typed back is not « replaced » on its way out.
  const [kept] = useState(dataKey?.recoveryKey === 'confirmed')
  return (
    <View style={{ flex: 1, backgroundColor: theme.primary }}>
      <BlueContext value={true}>
        <Screen onBack={() => router.back()}>
          <KeyStep replaces={kept} onDone={() => router.back()} />
        </Screen>
      </BlueContext>
    </View>
  )
}
