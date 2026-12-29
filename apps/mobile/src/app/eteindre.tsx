import { MODULE_GLYPHS } from '@capi/shared/module-settings'
import { dependentsOf, isModuleId, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { PowerOff } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { haptic } from '#/lib/haptics'
import { modulesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { switchModuleTo } from '#/settings/queries'
import { Button } from '#/ui/Button'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { SettingTile } from '#/ui/SettingTile'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * Before a parent takes its children off with it (ADR 0013 § 4, #981): the
 * icons of what goes off, greyed, rather than a sentence (the owner:
 * « plus visuel »). Nothing is deleted. Closing the panel leaves it on.
 */
export default function SwitchOffPanel() {
  const theme = useTheme()
  const { module } = useLocalSearchParams<{ module: string }>()
  const modules = useQuery(modulesQuery).data?.modules ?? []
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  if (!isModuleId(module)) return <Sheet>{null}</Sheet>
  const id = module
  const isOn = (other: ModuleId) =>
    modules.find((each) => each.id === other)?.enabled ?? false
  const taken = dependentsOf(id).filter(isOn)
  async function off() {
    setBusy(true)
    setFailure(null)
    try {
      await switchModuleTo(id, false)
      haptic.done()
      router.back()
    } catch (error) {
      haptic.refused()
      setFailure(saveFailure(error))
      setBusy(false)
    }
  }
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: 34,
          paddingBottom: 110,
          gap: 22,
        }}
      >
        <View style={{ alignItems: 'center', gap: 6 }}>
          <T
            size={22}
            weight={600}
            accessibilityRole="header"
            style={{ textAlign: 'center' }}
          >
            {`Éteindre ${MODULES[id].label}\u00A0?`}
          </T>
          <T color={theme.muted}>Rien n’est effacé</T>
        </View>
        <View
          accessibilityLabel="S’éteint aussi"
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: 10,
            rowGap: 16,
          }}
        >
          {taken.map((other) => (
            <View
              key={other}
              accessible
              style={{ width: 96, alignItems: 'center', gap: 8 }}
            >
              <SettingTile
                glyph={MODULE_GLYPHS[other]}
                color={theme.muted}
                size={52}
              />
              <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
                {MODULES[other].label}
              </T>
            </View>
          ))}
        </View>
        <Failure>{failure}</Failure>
      </ScrollView>
      <KeyboardDock>
        <Button
          icon={PowerOff}
          label="Éteindre"
          busy={busy}
          onPress={() => void off()}
        />
      </KeyboardDock>
    </Sheet>
  )
}
