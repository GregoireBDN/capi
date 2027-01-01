import type { ReactNode } from 'react'
import { useWindowDimensions } from 'react-native'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const NARROW = 360

/** The lines' text: a head over the card has it too, it sits on its column. */
export const useLineText = () =>
  useWindowDimensions().width > NARROW
    ? { size: 19, gap: 11 }
    : { size: 16.5, gap: 8 }

/** From the card's edge to a line's text. */
export const LINE_PAD = 18

/**
 * A line of the page's white cards (#1900): a name, its figures, no icon; a
 * tap opens it. A long name takes the lines it needs.
 */
export function ReviewLine({
  name,
  label,
  onPress,
  children,
}: {
  name: string
  /** What VoiceOver reads: the name, the figures, where it leads. */
  label: string
  onPress: () => void
  children: ReactNode
}) {
  const { size, gap } = useLineText()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        gap,
        minHeight: 48,
        paddingVertical: 8,
        paddingHorizontal: LINE_PAD,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={size} style={{ flex: 1 }}>
        {name}
      </T>
      {children}
    </Press>
  )
}
