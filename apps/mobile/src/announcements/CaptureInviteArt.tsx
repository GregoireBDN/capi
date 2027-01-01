import { CAPTURE_INVITE_LINES } from '@capi/shared/capture-invite'
import { Check, Coffee, ShoppingBasket, TrainFront } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'

type Line = (typeof CAPTURE_INVITE_LINES)[number]

const ICONS: Record<Line['icon'], LucideIcon> = {
  coffee: Coffee,
  basket: ShoppingBasket,
  train: TrainFront,
}

/** The older ones sink into the blue behind the last. */
const DEPTHS = [
  { opacity: 1, scale: 1 },
  { opacity: 0.7, scale: 0.94 },
  { opacity: 0.4, scale: 0.88 },
]

/** Purchases already noted by themselves (#1866), the web's: no amount. */
export function CaptureInviteArt() {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ gap: 10 }}
    >
      {CAPTURE_INVITE_LINES.map(({ icon, name, tone }, i) => (
        <View
          key={name}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            padding: 13,
            borderRadius: 26,
            backgroundColor: '#ffffff',
            boxShadow: theme.shadow,
            opacity: DEPTHS[i].opacity,
            transform: [{ scale: DEPTHS[i].scale }],
          }}
        >
          <Disc
            icon={ICONS[icon]}
            color={theme[tone]}
            solid
            size={54}
            style={{ borderRadius: 17 }}
          />
          <T size={21} weight={500} color="#14161c" style={{ flex: 1 }}>
            {name}
          </T>
          <Disc icon={Check} color={theme.primary} solid size={32} />
        </View>
      ))}
    </View>
  )
}
