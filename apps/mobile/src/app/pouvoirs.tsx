import { ASSISTANT_RULES } from '@capi/shared/access-labels'
import { openCapabilities } from '@capi/shared/assistant-capabilities'
import type { Capability } from '@capi/shared/assistant-capabilities'
import { Ban, Check, Sparkles } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { Pill } from '#/assistants/Bits'
import { CAPABILITY_ICONS } from '#/assistants/icons'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { moduleTone } from '#/lib/module-tones'
import { useModuleClosed, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Sheet } from '#/ui/Sheet'
import { T, TIGHT_TEXT } from '#/ui/T'

/** Under these widths the tiles' names are drawn smaller. */
const SMALL = 350
const USUAL = 390

function Tile({
  capability,
  off,
  chosen,
  onPress,
}: {
  capability: Capability
  off: boolean
  chosen: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  // Three a line down to the smallest iPhone: the name never breaks in a word.
  const size = width < SMALL ? 12 : width < USUAL ? 13.5 : 14.5
  const tone = capability.module ? moduleTone(capability.module) : 'primary'
  return (
    <View style={{ width: '33.33%', padding: 4 }}>
      <Press
        accessibilityRole="button"
        accessibilityLabel={`${capability.does}${off ? ', module coupé' : ''}`}
        accessibilityState={{ selected: chosen }}
        onPress={onPress}
        style={{
          minHeight: 92,
          borderRadius: radii.control,
          padding: 2,
          gap: 7,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.panelCard,
          boxShadow: chosen ? `inset 0 0 0 2px ${theme.primary}` : undefined,
        }}
      >
        <Disc
          icon={CAPABILITY_ICONS[capability.key] ?? Sparkles}
          color={off ? null : theme[tone]}
        />
        <T
          size={size}
          maxFontSizeMultiplier={TIGHT_TEXT}
          weight={500}
          color={off ? theme.muted : undefined}
          numberOfLines={2}
          style={{ textAlign: 'center' }}
        >
          {capability.short}
        </T>
      </Press>
    </View>
  )
}

/**
 * « Ce qu’il peut faire » (#1290), a half panel: the two rules every
 * assistant keeps as two pills, then one tile per thing it reaches, greyed
 * when its module is off; a tap on a tile says how, then what to ask, word for word.
 */
export default function CapabilitiesPanel() {
  const theme = useTheme()
  const isOn = useModules()
  const parts = openCapabilities(useModuleClosed())
  const [open, setOpen] = useState<string | null>(null)
  const isOff = (capability: Capability) =>
    capability.module !== undefined && !isOn(capability.module)
  const asked = parts.find((capability) => capability.key === open)
  return (
    <Sheet>
      <PanelPage title="Ce qu’il peut faire" foot={40}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill icon={Check} color={theme.good}>
            {ASSISTANT_RULES.asks}
          </Pill>
          <Pill icon={Ban} color={theme.destructive}>
            {ASSISTANT_RULES.neverDeletes}
          </Pill>
        </View>
        <View accessibilityLiveRegion="polite" style={{ minHeight: 48 }}>
          <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
            {asked
              ? isOff(asked)
                ? 'Module coupé'
                : asked.detail
              : 'Touche une case pour un exemple'}
          </T>
          {asked && !isOff(asked) && (
            <T size={16.5} style={{ textAlign: 'center' }}>
              {asked.ask}
            </T>
          )}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}>
          {parts.map((capability) => (
            <Tile
              key={capability.key}
              capability={capability}
              off={isOff(capability)}
              chosen={capability.key === open}
              onPress={() => {
                haptic.choice()
                setOpen(capability.key)
              }}
            />
          ))}
        </View>
      </PanelPage>
    </Sheet>
  )
}
