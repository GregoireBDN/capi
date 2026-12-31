import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const KEY = 44

/**
 * A year big on the left, thin blue ‹ › on the right with nothing behind
 * them (the owner's « Flèches fines », 2026-12-31, over round keys, « pas
 * dingues »): the month picker's and « Documents »'.
 */
export function YearTurn({
  year,
  first,
  last,
  onChange,
}: {
  year: number
  /** The first and the last year one can choose. */
  first: number
  last: number
  onChange: (year: number) => void
}) {
  const theme = useTheme()
  const arrow = (label: string, Icon: LucideIcon, by: number) => {
    const disabled = by < 0 ? year <= first : year >= last
    return (
      <Press
        sink={0.85}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          haptic.key()
          onChange(year + by)
        }}
        style={{
          width: KEY,
          height: KEY,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.3 : 1,
        }}
      >
        <Icon size={28} color={theme.primary} strokeWidth={2.4} />
      </Press>
    )
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingLeft: 12,
      }}
    >
      <T size={40} weight="figure" tabular accessibilityLiveRegion="polite">
        {String(year)}
      </T>
      <View style={{ flexDirection: 'row' }}>
        {arrow('Année précédente', ChevronLeft, -1)}
        {arrow('Année suivante', ChevronRight, 1)}
      </View>
    </View>
  )
}
