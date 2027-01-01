import type { GlyphName } from '@capi/shared/phosphor.gen'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Pencil,
  RefreshCw,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { SettingTile } from '#/ui/SettingTile'
import { Press } from '#/ui/Press'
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
        numberOfLines={1}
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

/** One thing Capi found, or is still looking for: a white card of a line. */
export function FoundLine({
  done = true,
  children,
}: {
  done?: boolean
  children: string
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        minHeight: 60,
        borderRadius: 22,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
      }}
    >
      <Disc
        icon={done ? Check : RefreshCw}
        color={done ? theme.good : theme.primary}
      />
      <T size={19} weight={500} color={done ? undefined : theme.muted}>
        {children}
      </T>
    </Card>
  )
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const SIZE = 150
const STROKE = 15
const RADIUS = (SIZE - STROKE) / 2
const LENGTH = 2 * Math.PI * RADIUS

/** How far the reading is, as a ring around its figure. */
export function Ring({ share }: { share: number }) {
  const ink = useInk()
  const still = useReducedMotion()
  const drawn = useSharedValue(still ? share : 0)
  useEffect(() => {
    drawn.value = still
      ? share
      : withTiming(share, {
          duration: 700,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        })
  }, [share, still, drawn])
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - drawn.value),
  }))
  const percent = `${Math.round(share * 100)}\u00a0%`
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Lecture du relevé, ${percent}`}
      style={{
        width: SIZE,
        height: SIZE,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={SIZE}
        height={SIZE}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={ink.track}
          strokeWidth={STROKE}
          fill="none"
        />
        <AnimatedCircle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={ink.text}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          animatedProps={arc}
          fill="none"
        />
      </Svg>
      <T size={30} weight="figure" color={ink.text} maxFontSizeMultiplier={1}>
        {percent}
      </T>
    </View>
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
  added = false,
  renames = false,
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
  /** An account of this kind is there: its disc is filled. */
  added?: boolean
  /** Touching it changes its name: a pencil, in the arrow's place. */
  renames?: boolean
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
            solid={added}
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
