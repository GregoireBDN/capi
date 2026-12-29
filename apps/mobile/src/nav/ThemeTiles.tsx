import { THEME_WORDS } from '@capi/shared/settings-list'
import { Check } from 'lucide-react-native'
import { useId } from 'react'
import { View } from 'react-native'
import { ClipPath, Defs, G, Polygon, Rect, Svg } from 'react-native-svg'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { colors, radii } from '#/lib/tokens'
import type { ThemeChoice } from '#/lib/device'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: THEME_WORDS.light },
  { value: 'dark', label: THEME_WORDS.dark },
  { value: 'auto', label: THEME_WORDS.auto },
]

/** The theme as three pictures: a little screen in each look. */
export function ThemeTiles({
  value,
  onChange,
}: {
  value: ThemeChoice
  onChange: (value: ThemeChoice) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', gap: 10 }}
    >
      {THEMES.map((own) => {
        const chosen = own.value === value
        return (
          <Press
            key={own.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={own.label}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(own.value)
            }}
            style={{
              flex: 1,
              gap: 9,
              padding: 9,
              paddingBottom: 13,
              alignItems: 'center',
              borderRadius: radii.card,
              borderWidth: 2,
              borderColor: chosen ? theme.primary : theme.card,
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <Look mode={own.value} />
            <T
              size={16.5}
              weight={500}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {own.label}
            </T>
            <Tick on={chosen} />
          </Press>
        )
      })}
    </View>
  )
}

/** The round check under a theme's name, as on the web (#1543). */
function Tick({ on }: { on: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: on ? theme.primary : mix(theme.muted, theme.card, 0.4),
        backgroundColor: on ? theme.primary : undefined,
      }}
    >
      {on && <Check size={14} strokeWidth={3} color={theme.onPrimary} />}
    </View>
  )
}

function Look({ mode }: { mode: ThemeChoice }) {
  const half = useId()
  return (
    <View
      style={{
        width: '100%',
        aspectRatio: 3 / 4,
        borderRadius: 14,
        overflow: 'hidden',
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 60 80">
        <Defs>
          <ClipPath id={half}>
            <Polygon points="60,0 60,80 0,80" />
          </ClipPath>
        </Defs>
        <LittleScreen look={mode === 'dark' ? 'dark' : 'light'} />
        {mode === 'auto' && (
          <G clipPath={`url(#${half})`}>
            <LittleScreen look="dark" />
          </G>
        )}
      </Svg>
    </View>
  )
}

/** A big figure and its bar, two cards and their lines, the tab bar. */
function LittleScreen({ look }: { look: 'light' | 'dark' }) {
  const c = colors[look]
  return (
    <>
      <Rect width={60} height={80} fill={c.background} />
      <Rect x={8} y={9} width={26} height={7} rx={2} fill={c.foreground} />
      <Rect x={8} y={20} width={44} height={3} rx={1.5} fill={c.border} />
      <Rect x={8} y={20} width={28} height={3} rx={1.5} fill={c.primary} />
      <Rect x={8} y={29} width={44} height={13} rx={4} fill={c.card} />
      <Rect x={13} y={34} width={18} height={3} rx={1.5} fill={c.border} />
      <Rect x={40} y={34} width={8} height={3} rx={1.5} fill={c.foreground} />
      <Rect x={8} y={46} width={44} height={13} rx={4} fill={c.card} />
      <Rect x={13} y={51} width={22} height={3} rx={1.5} fill={c.border} />
      <Rect x={40} y={51} width={8} height={3} rx={1.5} fill={c.foreground} />
      <Rect x={12} y={66} width={36} height={9} rx={4.5} fill={c.card} />
      <Rect x={26.5} y={67} width={7} height={7} rx={3.5} fill={c.primary} />
    </>
  )
}
