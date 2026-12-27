import { MODULE_GROUPS, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { SECTION_TONES } from '#/lib/module-tones'
import { pageOf } from '#/lib/pages'
import { pale, useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

const HEIGHT = 56

/** « De quoi as-tu besoin ? » (#985): one pill per module, ticked or not. */
export function NeedPills({
  chosen,
  onFlip,
}: {
  chosen: ReadonlySet<ModuleId>
  onFlip: (id: ModuleId) => void
}) {
  return (
    <>
      {MODULE_GROUPS.map(({ label, modules }, group) => (
        <View key={label} style={{ gap: 10 }}>
          <SectionTitle>{label}</SectionTitle>
          {modules.map((id) => (
            <NeedPill
              key={id}
              id={id}
              tone={SECTION_TONES[group % SECTION_TONES.length] ?? 'chart1'}
              on={chosen.has(id)}
              onFlip={() => onFlip(id)}
            />
          ))}
        </View>
      ))}
    </>
  )
}

/** The tone of a module's section, as in Réglages › Modules. */
export const needTone = (id: ModuleId): Tone => {
  const group = MODULE_GROUPS.findIndex(({ modules }) => modules.includes(id))
  return SECTION_TONES[Math.max(group, 0) % SECTION_TONES.length] ?? 'chart1'
}

export function NeedPill({
  id,
  tone,
  label = MODULES[id].need,
  on,
  onFlip,
}: {
  id: ModuleId
  tone: Tone
  /** What Capi found for it, in place of the need: « 6 abonnements trouvés ». */
  label?: string
  on: boolean
  onFlip: () => void
}) {
  const theme = useTheme()
  const color = theme[tone]
  // « Placements » has no page of its own: its accounts are in Patrimoine.
  const page = pageOf(MODULES[id].pages[0] ?? '') ?? '/net-worth'
  return (
    <Press
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic.choice()
        onFlip()
      }}
      style={{
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingLeft: 10,
        paddingRight: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 2,
        borderColor: on ? color : theme.card,
        backgroundColor: on ? pale(color, theme.card, theme) : theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Disc icon={PAGE_ICONS[page]} color={color} solid={on} />
      <T
        weight={500}
        color={on ? theme.foreground : theme.muted}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      {on && <Check size={20} strokeWidth={3} color={color} />}
    </Press>
  )
}
