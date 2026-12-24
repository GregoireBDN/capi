import { Minus, Plus } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * A line set by − / + keys: its disc, its name over a short line, then the
 * value between the two keys. Without `onStep` it only says its value.
 */
export function StepRow({
  disc,
  name,
  note,
  value,
  less,
  more,
  stacked = false,
  onStep,
}: {
  disc: ReactNode
  name: string
  note?: string
  /** « 25 % », « −40,00 € ». */
  value: string
  /** What − and + do, for VoiceOver; `off` greys the key. */
  less?: { label: string; off: boolean }
  more?: { label: string; off: boolean }
  /** The keys on a line of their own, under the name: for an amount with cents. */
  stacked?: boolean
  onStep?: (direction: 1 | -1) => void
}) {
  const theme = useTheme()
  const step = (direction: 1 | -1) => {
    haptic.key()
    onStep?.(direction)
  }
  const keys = (
    <>
      {less && onStep && (
        <RoundKey
          kind="band"
          label={less.label}
          icon={Minus}
          disabled={less.off}
          onPress={() => step(-1)}
        />
      )}
      <T
        size={17}
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        accessibilityLiveRegion="polite"
        style={{ minWidth: 52, textAlign: 'center', flexGrow: stacked ? 1 : 0 }}
      >
        {value}
      </T>
      {more && onStep && (
        <RoundKey
          kind="band"
          label={more.label}
          icon={Plus}
          disabled={more.off}
          onPress={() => step(1)}
        />
      )}
    </>
  )
  const line = { gap: 10, flexDirection: 'row', alignItems: 'center' } as const
  return (
    <View style={{ gap: 6, paddingVertical: 6, paddingHorizontal: 8 }}>
      <View style={{ ...line, minHeight: 48 }}>
        {disc}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={18} weight={500} numberOfLines={1}>
            {name}
          </T>
          {note && (
            <T size={15.5} color={theme.muted} numberOfLines={1}>
              {note}
            </T>
          )}
        </View>
        {!stacked && keys}
      </View>
      {stacked && <View style={line}>{keys}</View>}
    </View>
  )
}
