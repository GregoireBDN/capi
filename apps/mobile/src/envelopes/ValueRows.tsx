import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

export interface ValueRow {
  id: string
  disc: ReactNode
  /** Whole, on as many lines as it needs (#1275). */
  name: string
  /** On the right: a share, an amount. */
  value: string
  /** What a tap opens; without it the row only says its value. */
  onOpen?: () => void
}

/** No disc on the narrowest phones: the name keeps its room. */
const NARROW = 360

/**
 * A name and its value, one row each (#1275, the owner's « des lignes
 * simples »): nothing is set on the row, a tap opens what sets it.
 */
export function ValueRows({ rows }: { rows: readonly ValueRow[] }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  return (
    <Card style={{ padding: 6, gap: 3 }}>
      {rows.map((row) => {
        const inside = (
          <>
            {width >= NARROW && row.disc}
            <T size={18} style={{ flex: 1, minWidth: 0 }}>
              {row.name}
            </T>
            <T
              size={17}
              color={theme.muted}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {row.value}
            </T>
            <ChevronRight
              size={18}
              color={theme.muted}
              style={{ opacity: row.onOpen ? 1 : 0 }}
            />
          </>
        )
        const line = {
          minHeight: 56,
          gap: 12,
          paddingHorizontal: 9,
          paddingVertical: 8,
          borderRadius: 20,
          flexDirection: 'row',
          alignItems: 'center',
        } as const
        const { onOpen } = row
        if (!onOpen)
          return (
            <View key={row.id} accessible style={line}>
              {inside}
            </View>
          )
        return (
          <Press
            key={row.id}
            sink={0.98}
            accessibilityLabel={[row.name, row.value, 'régler']
              .filter(Boolean)
              .join(', ')}
            onPress={() => {
              haptic.open()
              onOpen()
            }}
            style={line}
          >
            {inside}
          </Press>
        )
      })}
    </Card>
  )
}
