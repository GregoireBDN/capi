import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** A titled card of a panel: a few muted words over its lines. */
export function Block({
  title,
  tone,
  children,
}: {
  title?: string
  /** The title's colour: the amber of a warning. */
  tone?: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 8 }}>
      {title && (
        <T
          size={16.5}
          weight={600}
          color={tone ?? theme.muted}
          accessibilityRole="header"
          style={{ paddingHorizontal: 6 }}
        >
          {title}
        </T>
      )}
      <Card style={{ paddingVertical: 6 }}>{children}</Card>
    </View>
  )
}

/**
 * A line of a panel's card: what it is about, a few muted words under it,
 * its figure at the end. Never cut: a long name takes the lines it needs.
 */
export function Line({
  leading,
  title,
  note,
  value,
  tone,
  noteTone,
  onPress,
  label,
}: {
  leading?: ReactNode
  title: string
  note?: string
  value?: string
  /** The figure's colour. */
  tone?: string
  /** The colour of the words under the name: something is late. */
  noteTone?: string
  onPress?: () => void
  /** What VoiceOver says of a line that opens something. */
  label?: string
}) {
  const theme = useTheme()
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 1 }}>
        <T size={18} weight={500}>
          {title}
        </T>
        {note && (
          <T size={16} color={noteTone ?? theme.muted}>
            {note}
          </T>
        )}
      </View>
      {value && (
        <T
          size={18}
          weight={600}
          tabular
          color={tone}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0, maxWidth: '50%', textAlign: 'right' }}
        >
          {value}
        </T>
      )}
    </>
  )
  const layout = {
    minHeight: 52,
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  }
  if (onPress)
    return (
      <Press
        sink={0.98}
        accessibilityLabel={label}
        onPress={onPress}
        style={layout}
      >
        {body}
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    )
  return (
    <View accessible style={layout}>
      {body}
    </View>
  )
}

/** A sentence on the panel itself. */
export function Words({ children, tone }: { children: string; tone?: string }) {
  const theme = useTheme()
  return (
    <T size={17.5} color={tone ?? theme.muted} style={{ paddingHorizontal: 6 }}>
      {children}
    </T>
  )
}
