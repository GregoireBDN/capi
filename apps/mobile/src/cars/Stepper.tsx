import { Minus, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * A figure between « − » and « + » on a track: « × 20 /mois », a share in
 * %. The keys stop at the bounds.
 */
export function Stepper({
  label,
  value,
  unit,
  less,
  more,
  onLess,
  onMore,
}: {
  /** What is counted, for VoiceOver: « Fois par mois ». */
  label: string
  /** As written: « × 20 », « 40 % ». */
  value: string
  /** A few muted letters after it: « /mois ». */
  unit?: string
  /** What « − » and « + » say; none: the key is at its bound. */
  less: string | null
  more: string | null
  onLess: () => void
  onMore: () => void
}) {
  const theme = useTheme()
  const tap = (run: () => void) => () => {
    haptic.key()
    run()
  }
  return (
    <View
      accessibilityLabel={`${label}, ${value}${unit ?? ''}`}
      style={{
        height: 52,
        borderRadius: 26,
        paddingHorizontal: 4,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: theme.track,
      }}
    >
      <RoundKey
        kind="card"
        label={less ?? 'Au plus bas'}
        icon={Minus}
        disabled={less === null}
        onPress={tap(onLess)}
      />
      <T
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flexShrink: 1 }}
      >
        {value}
        {unit && (
          <T size={15.5} color={theme.muted}>
            {unit}
          </T>
        )}
      </T>
      <RoundKey
        kind="card"
        label={more ?? 'Au plus haut'}
        icon={Plus}
        disabled={more === null}
        onPress={tap(onMore)}
      />
    </View>
  )
}
