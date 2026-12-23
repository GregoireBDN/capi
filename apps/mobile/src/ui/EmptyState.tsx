import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from './Card'
import { Disc } from './Disc'
import { T } from './T'

/** Nothing yet: a big disc, a few words, the one action that fixes it. */
export function EmptyState({
  icon,
  title,
  note,
  color,
  inline = false,
  children,
}: {
  icon: LucideIcon
  /** « Pas encore de budget », never a sentence. */
  title: string
  /** One short line of facts. */
  note?: string
  /** The disc's colour, the primary without one. */
  color?: string
  /** Inside a card: smaller, without its own. */
  inline?: boolean
  /** One `Button`, at most a quiet second one. */
  children?: ReactNode
}) {
  const theme = useTheme()
  const content = (
    <>
      <Disc
        icon={icon}
        color={color ?? theme.primary}
        size={inline ? 68 : 96}
      />
      <T
        size={22}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {title}
      </T>
      {note && (
        <T color={theme.muted} tabular style={{ textAlign: 'center' }}>
          {note}
        </T>
      )}
      {children && (
        <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 4 }}>
          {children}
        </View>
      )}
    </>
  )
  const layout = { alignItems: 'center' as const, gap: 14 }
  if (inline) return <View style={[layout, { padding: 14 }]}>{content}</View>
  return <Card style={[layout, { padding: 26 }]}>{content}</Card>
}
