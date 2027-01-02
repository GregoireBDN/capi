import { Check, Clock, Contrast, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { monthShort } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from './Card'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/** Where a month stands: a shape of its own, never a colour alone. */
type MonthMark = 'done' | 'part' | 'waiting' | 'warning' | 'add'

export interface CalendarMonth {
  /** `YYYY-MM`. */
  month: string
  /** In full, for VoiceOver: « Mars 2027 : 168 € ». */
  label: string
  /** Under the name, already written. */
  amount?: string
  mark?: MonthMark
  /** Nothing in it: its figure in grey, « – » without one. */
  empty?: boolean
  current?: boolean
  chosen?: boolean
  disabled?: boolean
  onPress?: () => void
}

const DISC = 52
const CELL = 54
const LINE = 20
const A_LINE = 4

/**
 * A year as twelve months, four a line (#1272; « Les mois », #2007), in one
 * white card: each its name over its figure, a sign only where there is
 * something to say, the chosen one solid blue.
 */
export function YearCalendar({
  months,
  plain = false,
}: {
  /** In order; they may start in any month. */
  months: readonly CalendarMonth[]
  /**
   * To choose a month (`DayGrid`, the month picker): names alone on a card
   * the screen draws, only the chosen month a disc.
   */
  plain?: boolean
}) {
  const grid = (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: plain ? 14 : 8,
      }}
    >
      {months.map((month) => (
        <Month key={month.month} month={month} plain={plain} />
      ))}
    </View>
  )
  if (plain) return grid
  return (
    <Card style={{ paddingHorizontal: 5, paddingVertical: 12 }}>{grid}</Card>
  )
}

function Month({ month, plain }: { month: CalendarMonth; plain: boolean }) {
  const { chosen = false, onPress } = month
  const layout = {
    width: `${100 / A_LINE}%` as const,
    alignItems: 'center' as const,
  }
  const body = plain ? <MonthDisc month={month} /> : <MonthCell month={month} />
  if (!onPress)
    return (
      <View accessible accessibilityLabel={month.label} style={layout}>
        {body}
      </View>
    )
  return (
    <Press
      disabled={month.disabled}
      accessibilityLabel={month.label}
      accessibilityState={{ selected: chosen, disabled: month.disabled }}
      onPress={() => {
        haptic.choice()
        onPress()
      }}
      style={[layout, { opacity: plain && month.disabled ? 0.45 : 1 }]}
    >
      {body}
    </Press>
  )
}

/** The name in grey over the month's figure, its sign before the figure. */
function MonthCell({ month }: { month: CalendarMonth }) {
  const theme = useTheme()
  const { chosen = false, current = false, amount, mark } = month
  const none = month.empty || (!mark && amount === undefined)
  // Never a hole under a name (the owner, 2027-01-02).
  const figure = amount ?? (mark ? undefined : '–')
  return (
    <View
      style={{
        alignSelf: 'stretch',
        minHeight: CELL,
        gap: 3,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: chosen ? theme.primary : undefined,
      }}
    >
      <T
        size={15}
        maxFontSizeMultiplier={TIGHT_TEXT}
        weight={current ? 700 : 500}
        color={cellName(month, theme)}
      >
        {monthShort(month.month)}
      </T>
      <View
        style={{
          height: LINE,
          maxWidth: '100%',
          gap: 3,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {mark && (
          <Mark
            mark={mark}
            size={amount === undefined ? 20 : 13}
            ink={chosen ? theme.onPrimary : undefined}
          />
        )}
        {figure !== undefined && (
          <T
            size={15}
            maxFontSizeMultiplier={TIGHT_TEXT}
            weight={none ? 500 : 700}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            color={figureInk(month, none, theme)}
            style={{ flexShrink: 1 }}
          >
            {figure}
          </T>
        )}
      </View>
    </View>
  )
}

function figureInk({ chosen }: CalendarMonth, none: boolean, theme: Theme) {
  if (chosen) return theme.onPrimary
  return none ? theme.muted : theme.foreground
}

function cellName({ chosen, current }: CalendarMonth, theme: Theme) {
  if (chosen) return theme.onPrimary
  return current ? theme.primary : theme.muted
}

/** The name alone, on a blue disc once chosen, the dot of today. */
function MonthDisc({ month }: { month: CalendarMonth }) {
  const theme = useTheme()
  const { chosen = false, empty = false, current = false } = month
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: chosen ? theme.primary : 'transparent',
        boxShadow: chosen ? theme.shadow : undefined,
      }}
    >
      <T
        size={16}
        maxFontSizeMultiplier={TIGHT_TEXT}
        weight={empty && !chosen ? 500 : 600}
        color={nameColor(month, theme)}
      >
        {monthShort(month.month)}
      </T>
      {current && (
        <View
          style={{
            position: 'absolute',
            bottom: 8,
            width: 5,
            height: 5,
            borderRadius: 2.5,
            backgroundColor: chosen ? theme.onPrimary : theme.primary,
          }}
        />
      )}
    </View>
  )
}

function nameColor({ chosen, empty, current }: CalendarMonth, theme: Theme) {
  if (chosen) return theme.onPrimary
  if (current) return theme.primary
  return empty ? theme.muted : theme.foreground
}

const ICONS = { done: Check, part: Contrast, waiting: Clock, add: Plus }

function Mark({
  mark,
  size,
  ink,
}: {
  mark: MonthMark
  size: number
  /** On the chosen month. */
  ink?: string
}) {
  const theme = useTheme()
  if (mark !== 'warning') {
    const Icon = ICONS[mark]
    const color = ink ?? (mark === 'waiting' ? theme.muted : theme.primary)
    return <Icon size={size} color={color} strokeWidth={2.6} />
  }
  return (
    <View
      style={{
        width: Math.min(size, 16),
        height: Math.min(size, 16),
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.warning,
      }}
    >
      <T
        size={size > 16 ? 11.5 : 10}
        weight={700}
        color={theme.onWarning}
        allowFontScaling={false}
      >
        !
      </T>
    </View>
  )
}
