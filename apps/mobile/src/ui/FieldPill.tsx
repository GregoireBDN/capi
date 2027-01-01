import { Search } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'

/** The pill's height, its left edge, its icon and what follows it. */
export const PILL = { height: 56, inset: 18, icon: 21, gap: 12, words: 18 }

/**
 * The white pill: the panel's fields and the home screen's way to them.
 * `lead`: what starts it, the magnifier otherwise.
 */
export function FieldPill({
  lead,
  children,
}: {
  lead?: ReactNode
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        height: PILL.height,
        borderRadius: PILL.height / 2,
        paddingLeft: PILL.inset,
        paddingRight: 8,
        gap: PILL.gap,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      {lead ?? <Search size={PILL.icon} color={theme.primary} />}
      {children}
    </View>
  )
}
