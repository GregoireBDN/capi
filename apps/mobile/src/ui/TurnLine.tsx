import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { createContext, useContext } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/**
 * How a page's header draws a month or a year under its title: `keys`, the
 * ‹ › on one small line, not a row of their own; once the page has moved
 * its `name` alone, which still opens the picker, `short` on a narrow phone.
 */
export const InHeader = createContext<false | 'keys' | 'name' | 'short'>(false)

const KEY = 26
/** The room a finger gets around a small key: 44 points in all. */
const REACH = (44 - KEY) / 2

interface Turn {
  label: string
  disabled: boolean
  onPress: () => void
}

function TurnKey({ icon: Icon, turn }: { icon: LucideIcon; turn: Turn }) {
  const theme = useTheme()
  return (
    <Press
      sink={0.9}
      hitSlop={REACH}
      accessibilityLabel={turn.label}
      accessibilityState={{ disabled: turn.disabled }}
      disabled={turn.disabled}
      onPress={turn.onPress}
      style={{
        width: KEY,
        height: KEY,
        borderRadius: KEY / 2,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: turn.disabled ? 0.35 : 1,
        backgroundColor: theme.band,
      }}
    >
      <Icon size={17} color={theme.primary} strokeWidth={2.6} />
    </Press>
  )
}

/**
 * ‹ Décembre 2026 › on one small line, in the page's header under its
 * title (the owner, 2026-12-27: no row of its own for the month). Its name
 * opens the picker; without `onOpen` it is plain words between the arrows
 * (the months of a person's « Les comptes »).
 */
export function TurnLine(props: {
  name: string
  /** The name on a narrow phone: « Déc. 2026 ». */
  short?: string
  /** What the name does, for VoiceOver. */
  label: string
  onOpen?: () => void
  before: Turn
  after: Turn
}) {
  const shape = useContext(InHeader)
  if (shape !== 'name' && shape !== 'short') return <TurnKeys {...props} />
  const { name, short, label, onOpen } = props
  return (
    <SmallName
      name={(shape === 'short' && short) || name}
      label={label}
      onOpen={onOpen}
    />
  )
}

/** « Décembre 2026 ⌄ », in the header's one line. */
function SmallName({
  name,
  label,
  onOpen,
}: {
  name: string
  label: string
  onOpen?: () => void
}) {
  const theme = useTheme()
  const word = (
    <T
      size={13.5}
      weight={600}
      color={theme.primary}
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
      style={{ lineHeight: 17, flexShrink: 1 }}
    >
      {name}
    </T>
  )
  if (!onOpen) return word
  return (
    <Press
      sink={0.97}
      // Up over the title, which it is the month of: 44 in all.
      hitSlop={{ top: 20, bottom: 8, left: 4, right: 12 }}
      accessibilityLabel={label}
      onPress={onOpen}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
    >
      {word}
      <ChevronDown size={13} color={theme.primary} strokeWidth={2.6} />
    </Press>
  )
}

function TurnKeys({
  name,
  label,
  onOpen,
  before,
  after,
}: {
  name: string
  /** What the name does, for VoiceOver. */
  label: string
  onOpen?: () => void
  before: Turn
  after: Turn
}) {
  const theme = useTheme()
  const word = (
    <T
      weight={600}
      color={onOpen ? theme.primary : undefined}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={TIGHT_TEXT}
    >
      {name}
    </T>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TurnKey icon={ChevronLeft} turn={before} />
      {onOpen ? (
        <Press
          sink={0.97}
          hitSlop={{ top: REACH, bottom: REACH }}
          accessibilityLabel={label}
          onPress={onOpen}
          style={{ flexShrink: 1 }}
        >
          {word}
        </Press>
      ) : (
        <View accessible accessibilityLabel={label} style={{ flexShrink: 1 }}>
          {word}
        </View>
      )}
      <TurnKey icon={ChevronRight} turn={after} />
    </View>
  )
}
