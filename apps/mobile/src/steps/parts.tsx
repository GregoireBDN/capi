import type { GlyphName } from '@capi/shared/phosphor.gen'
import { ArrowRight, Check, ChevronRight, Pencil } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SettingTile } from '#/ui/SettingTile'
import { SoonTag } from '#/ui/SoonTag'
import { T } from '#/ui/T'
import { useInk } from './ink'

/** A step's title, large and on the left like a poster's. */
export function Title({
  mark,
  title,
  note,
  centre = false,
  small = false,
}: {
  /** Before the title: a bank's logo. */
  mark?: ReactNode
  title: string
  note?: string
  centre?: boolean
  /** On one line, over a screen with a lot on it. */
  small?: boolean
}) {
  const ink = useInk()
  const align = centre ? 'center' : 'left'
  // The web's sizes on a phone (the owner, 2026-12-29).
  const narrow = useWindowDimensions().width < 360
  const large = small ? (narrow ? 26 : 32) : narrow ? 35 : 44
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {mark}
        <T
          size={centre ? 30 : large}
          weight={600}
          color={ink.text}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.1}
          style={{
            flex: mark ? undefined : 1,
            flexShrink: 1,
            textAlign: align,
            lineHeight: centre ? 34 : Math.round(large * 1.05),
            letterSpacing: -1,
          }}
        >
          {title}
        </T>
      </View>
      {note && (
        <T
          size={centre || small ? 19 : 22}
          color={ink.soft}
          style={{ textAlign: align }}
        >
          {note}
        </T>
      )}
    </View>
  )
}

/** Why it did not work: in white on the blue, where red cannot be read. */
export function Failure({ children }: { children: string | null }) {
  const theme = useTheme()
  const ink = useInk()
  if (!children) return null
  return (
    <T
      size={16}
      weight={500}
      color={ink.blue ? ink.text : theme.destructive}
      accessibilityRole="alert"
      style={{ textAlign: 'center' }}
    >
      {children}
    </T>
  )
}

/**
 * A way as a row: a white card on the blue, its icon, its name on one
 * line, an arrow. The rows of one screen all look the same: the same blue
 * disc, no words under the name (the owner, 2027-01-01). Not there yet
 * (`soon`): a pale outline of itself, « Bientôt » in the arrow's place.
 */
export function Way({
  icon,
  label,
  soon = false,
  busy = false,
  onPress,
}: {
  icon: LucideIcon
  label: string
  soon?: boolean
  busy?: boolean
  onPress?: () => void
}) {
  const theme = useTheme()
  const ink = useInk()
  return (
    <Press
      sink={0.98}
      disabled={soon || busy}
      accessibilityLabel={soon ? `${label}, bientôt` : label}
      accessibilityState={{ disabled: soon, busy }}
      onPress={() => {
        haptic.open()
        onPress?.()
      }}
      style={{
        minHeight: 60,
        borderRadius: 22,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        backgroundColor: soon ? ink.veil : theme.card,
        boxShadow: soon ? undefined : theme.shadow,
      }}
    >
      <Disc
        icon={icon}
        color={soon ? ink.text : theme.primary}
        size={36}
        base={soon ? ink.veil : undefined}
      />
      <T
        size={19}
        weight={600}
        numberOfLines={2}
        color={soon ? ink.text : undefined}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      {busy ? (
        <ActivityIndicator color={theme.muted} />
      ) : soon ? (
        <View
          style={{
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 3,
            backgroundColor: ink.veil,
          }}
        >
          <T size={14} weight={600} color={ink.text}>
            Bientôt
          </T>
        </View>
      ) : (
        <ArrowRight size={20} color={theme.muted} />
      )}
    </Press>
  )
}

/**
 * The welcome's key: on the blue it is white with blue text, on the pale
 * page the usual one; `quiet`, words alone.
 */
export function Key({
  label,
  icon: Icon,
  quiet = false,
  second = false,
  busy = false,
  disabled = false,
  onPress,
}: {
  label: string
  icon?: LucideIcon
  quiet?: boolean
  /** Beside the main one, as easy to touch: veiled on the blue. */
  second?: boolean
  busy?: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = useInk()
  const fill = second
    ? ink.veil
    : quiet
      ? ink.blue
        ? 'transparent'
        : theme.control
      : ink.blue
        ? theme.onPrimary
        : theme.primary
  const text = second
    ? ink.text
    : quiet
      ? ink.blue
        ? ink.soft
        : theme.foreground
      : ink.blue
        ? theme.primary
        : theme.onPrimary
  return (
    <Press
      disabled={busy || disabled}
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled }}
      onPress={onPress}
      style={{
        minHeight: 54,
        borderRadius: 27,
        paddingHorizontal: 14,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.45 : 1,
        backgroundColor: fill,
      }}
    >
      {busy ? (
        <ActivityIndicator color={text} />
      ) : (
        <>
          {Icon && <Icon size={20} color={text} />}
          <T weight={600} color={text}>
            {label}
          </T>
        </>
      )}
    </Press>
  )
}

/** The end of a `PickRow`: « Bientôt », what it holds, a pencil, an arrow or a tick. */
function PickEnd({
  amount,
  on,
  soon,
  renames,
}: {
  amount?: string
  on?: boolean
  soon: boolean
  renames: boolean
}) {
  const theme = useTheme()
  if (soon) return <SoonTag />
  if (renames)
    return (
      <>
        {amount !== undefined && (
          <T weight={600} tabular>
            {amount}
          </T>
        )}
        <Pencil size={17} color={theme.muted} />
      </>
    )
  if (amount !== undefined)
    return (
      <T weight={600} tabular>
        {amount}
      </T>
    )
  if (on === undefined) return <ChevronRight size={18} color={theme.muted} />
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? theme.primary : 'transparent',
        borderWidth: on ? 0 : 2,
        borderColor: theme.track,
      }}
    >
      {on && <Check size={15} strokeWidth={3.5} color={theme.onPrimary} />}
    </View>
  )
}

/**
 * A choice on one line of a white card (the owner's « Lignes blanches »,
 * 2026-12-28: one blue only): what it is in a disc, its name, then an
 * arrow when touching it goes on (or the `amount` already there), or a tick
 * when it is kept or not (`on`).
 */
export function PickRow({
  icon,
  mark,
  glyph,
  label,
  on,
  color,
  renames = false,
  solid = false,
  amount,
  soon = false,
  onPress,
}: {
  icon?: LucideIcon
  /** Drawn as it is, in place of `icon`: a coin's logo. */
  mark?: ReactNode
  /** A solid icon on its tile, in place of `icon` (a module, #1646). */
  glyph?: GlyphName
  label: string
  /** Kept or not; left out for a row that goes on. */
  on?: boolean
  /** The disc's colour, the action's unless said. */
  color?: string
  /** Touching it changes its name: a pencil, in the arrow's place. */
  renames?: boolean
  /** The colour itself under a white icon: an account. */
  solid?: boolean
  /** What it holds, in the arrow's place. */
  amount?: string
  /** Not open yet: greyed, it cannot be touched. */
  soon?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const off = on === false || soon
  return (
    <Press
      sink={0.98}
      disabled={soon}
      accessibilityRole={on === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={
        soon ? `${label}, bientôt` : amount ? `${label}, ${amount}` : label
      }
      accessibilityHint={renames ? 'Renommer' : undefined}
      accessibilityState={{ checked: on, disabled: soon }}
      onPress={() => {
        haptic.choice()
        onPress()
      }}
      style={{
        minHeight: 44,
        borderRadius: 16,
        paddingHorizontal: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {mark ??
        (glyph ? (
          <SettingTile
            glyph={glyph}
            color={off ? theme.muted : theme.primary}
          />
        ) : (
          <Disc
            icon={icon}
            color={soon ? theme.muted : (color ?? theme.primary)}
            solid={solid}
            size={32}
          />
        ))}
      <T
        weight={600}
        color={off ? theme.muted : theme.foreground}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      <PickEnd amount={amount} on={on} soon={soon} renames={renames} />
    </Press>
  )
}
