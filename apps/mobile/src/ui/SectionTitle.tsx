import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { CountBadge } from './CountBadge'
import { Press } from './Press'
import { T } from './T'

/**
 * A section's name on the page. With `onOpen` the whole line leads to the
 * section's page and ends with « Voir › » (or `pill`), after `lead` (two
 * initials);
 * `note` is a few muted words
 * under the name (« 3 comptes »); `count` is how many wait, right after
 * the name; `end` is the section's sum or a small key, at its end (after
 * « Voir › » with `onOpen`).
 */
export function SectionTitle({
  children,
  note,
  count,
  end,
  lead,
  pill = 'Voir',
  onOpen,
}: {
  children: string
  note?: string
  count?: number
  /** An `Amount`, a figure already written, or a small key. */
  end?: ReactNode
  /** In the « Voir › » pill, before the word. */
  lead?: ReactNode
  /** The pill's words: « Voir », or the sum the page explains. */
  pill?: string
  onOpen?: () => void
}) {
  const theme = useTheme()
  const name = (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T
          size={22}
          weight={700}
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {children}
        </T>
        {count !== undefined && <CountBadge value={count} />}
      </View>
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
  const line = (
    <Press
      sink={0.98}
      accessibilityLabel={`${children}, ${pill.toLocaleLowerCase('fr')}`}
      onPress={onOpen}
      style={{
        minHeight: 44,
        gap: 12,
        paddingLeft: 5,
        paddingRight: end ? 0 : 5,
        flexDirection: 'row',
        alignItems: 'center',
        flexGrow: end ? 1 : undefined,
        flexShrink: end ? 1 : undefined,
      }}
    >
      {name}
      <View
        style={{
          gap: 1,
          paddingLeft: lead ? 4 : 11,
          paddingRight: 6,
          paddingVertical: 3,
          borderRadius: 14,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.fill,
        }}
      >
        {lead}
        <T
          size={15}
          weight={600}
          allowFontScaling={false}
          style={lead ? { marginLeft: 6 } : undefined}
        >
          {pill}
        </T>
        <ChevronRight size={16} color={theme.foreground} />
      </View>
    </Press>
  )
  if (!end) return line
  return (
    <View
      style={{
        gap: 8,
        paddingRight: 5,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {line}
      {end}
    </View>
  )
}
