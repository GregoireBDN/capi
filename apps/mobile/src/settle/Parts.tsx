import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/** The first page of a panel: its title, then its cards and keys. */
export function FirstPage({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 60,
        gap: 16,
      }}
    >
      <T size={22} weight={600} accessibilityRole="header" numberOfLines={2}>
        {title}
      </T>
      {children}
    </ScrollView>
  )
}

/** Why a change was refused, said aloud. */
export function Refusal({ error }: { error: string | null }) {
  const theme = useTheme()
  if (!error) return null
  return (
    <T
      size={16}
      weight={500}
      color={theme.destructive}
      accessibilityRole="alert"
      style={{ textAlign: 'center' }}
    >
      {error}
    </T>
  )
}

/** A few muted words between two cards. */
export function Hint({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16} color={theme.muted} style={{ paddingHorizontal: 6 }}>
      {children}
    </T>
  )
}

/** A line of a form's card: its name, then what is typed. */
export function FieldLine({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <View
      style={{
        minHeight: 56,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={18} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </T>
      {children}
    </View>
  )
}
