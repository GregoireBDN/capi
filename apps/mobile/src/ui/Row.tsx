import { ChevronDown, ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from './Card'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

const HEIGHT = 64
const SLIM = 56
/** With less room than this for the name, the amount goes under it. */
const LEAST_NAME = 90

interface RowProps {
  /** In front: a `Disc`. */
  leading?: ReactNode
  title: string
  /** A few words, on one line. */
  subtitle?: string
  /** The line under the name is names, read whole: it wraps, never cut. */
  wrapSubtitle?: boolean
  /** On the right: an `Amount`, or a figure already written. */
  amount?: ReactNode
  /** Under the amount: a share, a gap. */
  note?: ReactNode
  /** A `Meter` under the name and the amount. */
  meter?: ReactNode
  /** After the amount: a state, a key. */
  trailing?: ReactNode
  onPress?: () => void
  /** Folds out: turns its ⌄. Without it a tapped row has a ›. */
  open?: boolean
  /**
   * No ›: a tap picks it among others, or its amount lines up with those of
   * rows that open nothing.
   */
  picks?: boolean
  /** One of several that can be ticked: said as a checkbox. */
  ticked?: boolean
  /** Its own white card, instead of a line in one. */
  card?: boolean
  /** One of many short lines in a card (Réglages). */
  slim?: boolean
}

/**
 * The one list row: a disc, the name, at most one short line, the amount, a
 * mark when it opens something. Rows are apart by space, never by a line.
 */
export function Row({
  onPress,
  open,
  ticked,
  picks = ticked !== undefined,
  card = false,
  slim = false,
  ...body
}: RowProps) {
  const layout: ViewStyle = {
    minHeight: slim ? SLIM : HEIGHT,
    gap: 13,
    paddingVertical: slim ? 6 : 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  }
  const line = onPress ? (
    <Press
      sink={0.98}
      onPress={onPress}
      accessibilityRole={ticked === undefined ? 'button' : 'checkbox'}
      accessibilityState={rowState(open, ticked)}
      style={layout}
    >
      <Body {...body} slim={slim} />
      {!picks && <Mark open={open} />}
    </Press>
  ) : (
    <View accessible={body.trailing === undefined} style={layout}>
      <Body {...body} slim={slim} />
    </View>
  )
  return card ? <Card>{line}</Card> : line
}

function rowState(open?: boolean, ticked?: boolean) {
  if (ticked !== undefined) return { checked: ticked }
  return open === undefined ? undefined : { expanded: open }
}

const written = (value: ReactNode, small = false) =>
  typeof value === 'string' ? <Figure small={small}>{value}</Figure> : value

function Figure({ small, children }: { small: boolean; children: string }) {
  const theme = useTheme()
  return (
    <T
      size={small ? 16.5 : 19}
      weight={small ? 400 : 600}
      color={small ? theme.muted : undefined}
      tabular
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
      style={{ flexShrink: 0 }}
    >
      {children}
    </T>
  )
}

function Body({
  leading,
  title,
  subtitle,
  wrapSubtitle = false,
  amount,
  note,
  meter,
  trailing,
  slim = false,
}: RowProps) {
  const theme = useTheme()
  const name = (
    <T
      weight={500}
      numberOfLines={2}
      style={{ flexGrow: 1, flexShrink: 1, flexBasis: LEAST_NAME }}
    >
      {title}
    </T>
  )
  const short = subtitle ? (
    <T
      size={16.5}
      color={theme.muted}
      numberOfLines={wrapSubtitle ? undefined : 1}
      style={{ flex: 1 }}
    >
      {subtitle}
    </T>
  ) : (
    <View style={{ flex: 1 }} />
  )
  const line: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  }
  return (
    <>
      {leading}
      <View style={{ flex: 1, gap: meter ? 6 : 1 }}>
        <View
          style={[
            line,
            { flexWrap: 'wrap', justifyContent: 'flex-end' },
            // Under the name on a narrow phone, close and on its left.
            slim && { justifyContent: 'flex-start', rowGap: 0 },
          ]}
        >
          {name}
          {written(amount)}
        </View>
        {meter}
        {(subtitle || note) && (
          <View style={line}>
            {short}
            {written(note, true)}
          </View>
        )}
      </View>
      {trailing}
    </>
  )
}

function Mark({ open }: { open?: boolean }) {
  const theme = useTheme()
  if (open === undefined) return <ChevronRight size={20} color={theme.muted} />
  return (
    <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
      <ChevronDown size={20} color={theme.muted} />
    </View>
  )
}
