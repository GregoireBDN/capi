import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Hatch } from './Hatch'
import { T } from './T'

/** `in` and `out`: an arrow for money coming or going. `hatch`: to come. */
type Marker = 'dot' | 'square' | 'in' | 'out' | 'hatch'

export interface LegendItem {
  label: string
  color: string
  /** Its figure: words, or an `Amount`. */
  amount?: ReactNode
  marker?: Marker
}

const MARK = 12

function Mark({ marker, color }: { marker: Marker; color: string }) {
  if (marker === 'in' || marker === 'out') {
    const Arrow = marker === 'in' ? ArrowDownLeft : ArrowUpRight
    return <Arrow size={18} color={color} strokeWidth={2.5} />
  }
  return (
    <View
      style={{
        width: MARK,
        height: MARK,
        overflow: 'hidden',
        borderRadius: marker === 'dot' ? MARK / 2 : 3,
        backgroundColor: marker === 'hatch' ? undefined : color,
      }}
    >
      {marker === 'hatch' && <Hatch color={color} height={MARK} />}
    </View>
  )
}

/** The names and figures of a bar or a curve: never the colour alone. */
export function Legend({
  items,
  list = false,
}: {
  items: readonly LegendItem[]
  /** One a line, the figure on the right. */
  list?: boolean
}) {
  const theme = useTheme()
  const size = list ? 19 : 16.5
  return (
    <View
      style={
        list
          ? { gap: 10 }
          : {
              flexDirection: 'row',
              flexWrap: 'wrap',
              columnGap: 16,
              rowGap: 6,
            }
      }
    >
      {items.map(({ label, color, amount, marker = 'dot' }) => (
        <View
          key={label}
          accessible
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            maxWidth: '100%',
          }}
        >
          <Mark marker={marker} color={color} />
          <T
            size={size}
            color={theme.muted}
            numberOfLines={1}
            style={list ? { flex: 1 } : { flexShrink: 1 }}
          >
            {label}
          </T>
          {typeof amount === 'string' ? (
            <T size={size} weight={600} tabular>
              {amount}
            </T>
          ) : (
            amount
          )}
        </View>
      ))}
    </View>
  )
}
