import { router } from 'expo-router'
import type { Href } from 'expo-router'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/** A titled group of Réglages: one colour per section, as on the web. */
export function SettingsSection({
  title,
  children,
}: {
  title?: string
  children: ReactNode
}) {
  return (
    <View style={{ gap: 11 }}>
      {title && <SectionTitle>{title}</SectionTitle>}
      {children}
    </View>
  )
}

/**
 * One setting in its own card: its icon and its name only (the owner's
 * « B · Icône seule »); what it holds is on the screen it opens. `state` is
 * a few words on its right.
 */
export function SettingsLink({
  icon,
  color,
  mark,
  title,
  state,
  warn = false,
  to,
  onPress,
}: {
  icon?: LucideIcon
  color?: string
  /** A mark that is not ours to redraw (Google's « G »), in place of the icon. */
  mark?: ReactNode
  title: string
  state?: string
  /** The state asks for something: « À ranger ». */
  warn?: boolean
  /** The page it opens; `onPress` for anything else. */
  to?: Href
  onPress?: () => void
}) {
  const theme = useTheme()
  return (
    <Row
      card
      leading={mark ?? <Disc icon={icon} color={color ?? null} />}
      title={title}
      amount={
        state && (
          <T
            size={16.5}
            color={warn ? theme.amber : theme.muted}
            numberOfLines={1}
          >
            {state}
          </T>
        )
      }
      onPress={() => {
        haptic.open()
        if (to) router.push(to)
        else onPress?.()
      }}
    />
  )
}
