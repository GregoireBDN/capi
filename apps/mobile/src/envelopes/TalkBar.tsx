import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48
/** The room « 3 500 € » and « reste 2 500 € » need, whatever the share. */
const LEAST_HELD = 96
const LEAST_LEFT = 132

/**
 * An envelope over its target as one thick bar that says it (the owner's
 * « A · Barre parlante », #1095, like the budget's): filled in the
 * envelope's colour as far as what is set aside, « 3 500 € » written in the
 * fill, « reste 2 500 € » in the white track. A full envelope is one
 * coloured bar, « ✓ objectif » at its end.
 */
export function TalkBar({
  heldCents,
  targetCents,
  color,
}: {
  heldCents: number
  targetCents: number
  color: string
}) {
  const theme = useTheme()
  const held = Math.max(heldCents, 0)
  const left = Math.max(targetCents - held, 0)
  const share = targetCents > 0 ? Math.min(held / targetCents, 1) : 1
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Sur l’objectif"
      accessibilityValue={{
        text: `De côté ${formatWholeEuros(held)}, ${left > 0 ? `reste ${formatWholeEuros(left)}` : 'objectif atteint'}`,
      }}
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        overflow: 'hidden',
        flexDirection: 'row',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flexGrow: Math.max(share, 0.001),
          flexBasis: 0,
          minWidth: LEAST_HELD,
          borderRadius: HEIGHT / 2,
          paddingHorizontal: 16,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: color,
        }}
      >
        <T
          weight={700}
          tabular
          color="#ffffff"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 1 }}
        >
          {formatWholeEuros(held)}
        </T>
        {left === 0 && (
          <T
            size={17}
            weight={600}
            color="#ffffff"
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
            style={{ opacity: 0.85 }}
          >
            ✓ objectif
          </T>
        )}
      </View>
      {left > 0 && (
        <View
          style={{
            flexGrow: 1 - share,
            flexBasis: 0,
            minWidth: LEAST_LEFT,
            paddingHorizontal: 16,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <T
            size={17}
            weight={600}
            tabular
            color={theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            reste {formatWholeEuros(left)}
          </T>
        </View>
      )}
    </View>
  )
}
