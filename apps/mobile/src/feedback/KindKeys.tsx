import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import type { FeedbackKind } from '@capi/shared/feedback'
import { Bug, CircleHelp, Lightbulb } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const LOOK: Record<
  FeedbackKind,
  { icon: LucideIcon; tone: (theme: Theme) => string }
> = {
  bug: { icon: Bug, tone: (theme) => theme.chart2 },
  lost: { icon: CircleHelp, tone: (theme) => theme.chart4 },
  idea: { icon: Lightbulb, tone: (theme) => theme.chart3 },
}
const KINDS = Object.keys(FEEDBACK_KINDS) as FeedbackKind[]

/** What it is about: three keys, the chosen one blue. */
export function KindKeys({
  value,
  onChange,
}: {
  value: FeedbackKind
  onChange: (kind: FeedbackKind) => void
}) {
  const theme = useTheme()
  return (
    <View accessibilityRole="radiogroup" style={{ flex: 1, gap: 10 }}>
      {KINDS.map((kind) => {
        const { icon: Icon, tone } = LOOK[kind]
        const picked = kind === value
        return (
          <Press
            key={kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            onPress={() => {
              if (picked) return
              haptic.choice()
              onChange(kind)
            }}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: radii.card,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: picked ? theme.primary : theme.card,
              boxShadow: picked ? undefined : theme.shadow,
            }}
          >
            <Icon size={22} color={picked ? theme.onPrimary : tone(theme)} />
            <T
              size={18}
              weight={600}
              maxFontSizeMultiplier={TIGHT_TEXT}
              numberOfLines={1}
              color={picked ? theme.onPrimary : theme.foreground}
              style={{ flexShrink: 1 }}
            >
              {FEEDBACK_KINDS[kind]}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
