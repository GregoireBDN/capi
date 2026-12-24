import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

/**
 * A section's name on the page. With `onOpen` the whole line leads to the
 * section's page and ends with « Voir › »; `note` is a few muted words
 * under the name (« 3 comptes »); `end` is the section's sum or a small
 * key, at its end.
 */
export function SectionTitle({
  children,
  note,
  end,
  onOpen,
}: {
  children: string
  note?: string
  /** An `Amount`, a figure already written, or a small key. */
  end?: ReactNode
  onOpen?: () => void
}) {
  const theme = useTheme()
  const name = (
    <View style={{ flex: 1 }}>
      <T size={22} weight={700} accessibilityRole="header" numberOfLines={1}>
        {children}
      </T>
      {note && (
        <T size={15.5} color={theme.muted} numberOfLines={1}>
          {note}
        </T>
      )}
    </View>
  )
  if (!onOpen)
    return (
      <View
        style={{
          gap: 12,
          paddingHorizontal: 5,
          marginBottom: 2,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {name}
        {end}
      </View>
    )
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${children}, voir`}
      onPress={onOpen}
      style={{
        minHeight: 44,
        gap: 12,
        paddingHorizontal: 5,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {name}
      <View
        style={{
          gap: 1,
          paddingLeft: 11,
          paddingRight: 6,
          paddingVertical: 3,
          borderRadius: 14,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.fill,
        }}
      >
        <T size={15} weight={600} allowFontScaling={false}>
          Voir
        </T>
        <ChevronRight size={16} color={theme.foreground} />
      </View>
    </Press>
  )
}
