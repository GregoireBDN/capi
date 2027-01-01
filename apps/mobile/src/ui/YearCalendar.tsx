import { Check, Clock, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import { ringArcs } from '#/lib/chart'
import { haptic } from '#/lib/haptics'
import { monthShort } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/** What waits or is settled in a month: a sign, never a colour alone. */
type MonthMark = 'done' | 'waiting' | 'warning' | 'add'

export interface CalendarMonth {
  /** `YYYY-MM`. */
  month: string
  /** In full, for VoiceOver: « Mars 2027 : 168 € ». */
  label: string
  /** Under the disc, already written. */
  amount?: string
  /** Clockwise from the top; none draws a plain disc. */
  ring?: { value: number; color: string }[]
  mark?: MonthMark
  /** Nothing in it: its name alone. */
  empty?: boolean
  current?: boolean
  chosen?: boolean
  disabled?: boolean
  onPress?: () => void
}

const DISC = 60
const STROKE = 5
const RADIUS = (DISC - STROKE) / 2
const TURN = 2 * Math.PI * RADIUS
const A_LINE = 4

/**
 * A year as twelve round months, four a line (#1272). On a page it sits on
 * the page itself, never in a card (#1488): a month's disc has its shadow.
 */
export function YearCalendar({
  months,
  ringTotal = 1,
  plain = false,
}: {
  /** In order; they may start in any month. */
  months: readonly CalendarMonth[]
  /** The value of a full ring. */
  ringTotal?: number
  /** Inside a card (`DayGrid`): names alone, only the chosen month a disc. */
  plain?: boolean
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
      {months.map((month) => (
        <Month
          key={month.month}
          month={month}
          ringTotal={ringTotal}
          plain={plain}
        />
      ))}
    </View>
  )
}

function Month({
  month,
  ringTotal,
  plain,
}: {
  month: CalendarMonth
  ringTotal: number
  plain: boolean
}) {
  const theme = useTheme()
  const { chosen = false, onPress } = month
  const layout = {
    width: `${100 / A_LINE}%` as const,
    alignItems: 'center' as const,
    gap: 6,
  }
  const body = (
    <>
      <MonthDisc month={month} ringTotal={ringTotal} plain={plain} />
      {month.amount !== undefined && (
        <T
          size={15}
          maxFontSizeMultiplier={TIGHT_TEXT}
          weight={700}
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          color={chosen ? theme.primary : undefined}
        >
          {month.amount}
        </T>
      )}
    </>
  )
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
      style={[layout, { opacity: month.disabled ? 0.45 : 1 }]}
    >
      {body}
    </Press>
  )
}

/** The disc of a month: its ring, its name, the dot of today, its sign. */
function MonthDisc({
  month,
  ringTotal,
  plain,
}: {
  month: CalendarMonth
  ringTotal: number
  plain: boolean
}) {
  const theme = useTheme()
  const { chosen = false, empty = false, current = false } = month
  const bare = !chosen && (empty || plain)
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: chosen
          ? theme.primary
          : bare
            ? 'transparent'
            : theme.card,
        boxShadow: bare ? undefined : theme.shadow,
      }}
    >
      {!chosen && !empty && month.ring && (
        <Ring parts={month.ring} total={ringTotal} />
      )}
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
            bottom: 11,
            width: 5,
            height: 5,
            borderRadius: 2.5,
            backgroundColor: chosen ? theme.onPrimary : theme.primary,
          }}
        />
      )}
      {month.mark && <Mark mark={month.mark} />}
    </View>
  )
}

function nameColor({ chosen, empty, current }: CalendarMonth, theme: Theme) {
  if (chosen) return theme.onPrimary
  if (current) return theme.primary
  return empty ? theme.muted : theme.foreground
}

function Ring({
  parts,
  total,
}: {
  parts: { value: number; color: string }[]
  total: number
}) {
  const theme = useTheme()
  const arcs = ringArcs(parts, total)
  const circle = {
    cx: DISC / 2,
    cy: DISC / 2,
    r: RADIUS,
    fill: 'none',
    strokeWidth: STROKE,
  }
  return (
    <Svg
      width={DISC}
      height={DISC}
      style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
    >
      <Circle {...circle} stroke={theme.track} />
      {arcs.map(({ start, share, color }) => (
        <Circle
          key={start}
          {...circle}
          stroke={color}
          strokeDasharray={`${share * TURN} ${TURN}`}
          strokeDashoffset={-start * TURN}
          strokeLinecap={arcs.length === 1 && share < 1 ? 'round' : 'butt'}
        />
      ))}
    </Svg>
  )
}

const MARK = 20

function Mark({ mark }: { mark: MonthMark }) {
  const theme = useTheme()
  const look = {
    done: { fill: theme.income, ink: '#ffffff', icon: Check },
    waiting: { fill: theme.track, ink: theme.muted, icon: Clock },
    warning: { fill: theme.warning, ink: theme.onWarning, icon: null },
    add: { fill: theme.primary, ink: theme.onPrimary, icon: Plus },
  }[mark]
  return (
    <View
      style={{
        position: 'absolute',
        top: -2,
        right: -2,
        width: MARK,
        height: MARK,
        borderRadius: MARK / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: look.fill,
      }}
    >
      {look.icon ? (
        <look.icon size={12} color={look.ink} strokeWidth={3} />
      ) : (
        <T size={13} weight={700} color={look.ink} allowFontScaling={false}>
          !
        </T>
      )}
    </View>
  )
}
