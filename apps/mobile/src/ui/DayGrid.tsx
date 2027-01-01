import {
  currentDay,
  formatDay,
  formatMonth,
  formatShortMonth,
  monthCells,
  monthOf,
  shiftMonth,
} from '@capi/shared/calendar'
import {
  canPickDay,
  monthRange,
  monthWithin,
  openingMonth,
} from '@capi/shared/day-grid'
import type { DayBounds } from '@capi/shared/day-grid'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { dayNumber } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { monthsOf, yearOf } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { Card } from './Card'
import { Press } from './Press'
import { RoundKey } from './RoundKey'
import { T, TIGHT_TEXT } from './T'
import { YearCalendar } from './YearCalendar'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const WEEK = `${100 / WEEKDAYS.length}%` as const
const CELL = 46
const DISC = 44
const HEADS = 28
/** Six weeks, always: nothing under the calendar moves. */
const TALL = HEADS + 6 * CELL
/** Narrower, the month is written short beside three keys. */
const NARROW = 400
const YEAR = 12

interface DayGridProps extends DayBounds {
  /** The chosen day, `''` when none. */
  value: string
  /** Today in Europe/Paris. */
  today?: string
  onPick: (day: string) => void
  /** One more key after ‹ › (the week's, which closes the calendar). */
  end?: ReactNode
}

/**
 * The one calendar where a day is chosen (#1655, the owner's « Chiffres
 * seuls »), the web's `DayGrid`: plain figures, a blue disc for the chosen
 * day alone, today in blue over a dot, pale days out of reach, no day of
 * another month. The month's name opens the twelve months, where ‹ › turn
 * the years.
 */
export function DayGrid({
  value,
  today = currentDay(),
  min,
  max,
  onPick,
  end,
}: DayGridProps) {
  const [month, setMonth] = useState(() =>
    openingMonth(value, today, { min, max }),
  )
  const [choosing, setChoosing] = useState(false)
  const span = monthRange(today, { min, max })
  return (
    <View style={{ gap: 8 }}>
      <GridHead
        month={month}
        span={span}
        choosing={choosing}
        onChoosing={setChoosing}
        onMonth={setMonth}
        end={end}
      />
      <View style={{ height: TALL }}>
        {choosing ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <YearCalendar
              plain
              months={monthsOf(yearOf(month)).map((own) => {
                const out = own < span.first || own > span.last
                return {
                  month: own,
                  label: formatMonth(own),
                  empty: out,
                  disabled: out,
                  current: own === monthOf(today),
                  chosen: own === month,
                  onPress: () => {
                    setMonth(own)
                    setChoosing(false)
                  },
                }
              })}
            />
          </View>
        ) : (
          <Days
            month={month}
            value={value}
            today={today}
            bounds={{ min, max }}
            onPick={onPick}
          />
        )}
      </View>
    </View>
  )
}

/** The calendar on a white card, wide enough for 44 points a day. */
export function DayCard(props: DayGridProps) {
  const { width } = useWindowDimensions()
  const narrow = width < 360
  return (
    <Card
      style={{
        paddingVertical: 10,
        paddingHorizontal: narrow ? 0 : 8,
        marginHorizontal: narrow ? -12 : 0,
      }}
    >
      <DayGrid {...props} />
    </Card>
  )
}

/** « Décembre 2026 ⌄ », which opens the months, then ‹ ›. */
function GridHead({
  month,
  span,
  choosing,
  onChoosing,
  onMonth,
  end,
}: {
  month: string
  span: { first: string; last: string }
  /** The months are shown: the year alone, and ‹ › turn years. */
  choosing: boolean
  onChoosing: (choosing: boolean) => void
  onMonth: (month: string) => void
  end?: ReactNode
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const size = choosing ? 4 : 7
  const turn = (by: number) => {
    haptic.key()
    onMonth(monthWithin(shiftMonth(month, choosing ? by * YEAR : by), span))
  }
  const full = formatMonth(month)
  const short = formatShortMonth(month)
  const named =
    end && width < NARROW
      ? short.charAt(0).toUpperCase() + short.slice(1)
      : full
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Press
        accessibilityLabel={
          choosing
            ? `${month.slice(0, 4)}, revenir aux jours`
            : `${full}, changer de mois`
        }
        accessibilityState={{ expanded: choosing }}
        onPress={() => {
          haptic.key()
          onChoosing(!choosing)
        }}
        style={{
          flexShrink: 1,
          height: 44,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <T
          size={20}
          weight={700}
          maxFontSizeMultiplier={TIGHT_TEXT}
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {choosing ? month.slice(0, 4) : named}
        </T>
        <View style={{ transform: [{ rotate: choosing ? '180deg' : '0deg' }] }}>
          <ChevronDown size={16} color={theme.primary} strokeWidth={3} />
        </View>
      </Press>
      <View style={{ flexDirection: 'row', gap: 6, marginLeft: 'auto' }}>
        <RoundKey
          kind="band"
          label={choosing ? 'Année précédente' : 'Mois précédent'}
          icon={ChevronLeft}
          disabled={month.slice(0, size) <= span.first.slice(0, size)}
          onPress={() => turn(-1)}
        />
        <RoundKey
          kind="band"
          label={choosing ? 'Année suivante' : 'Mois suivant'}
          icon={ChevronRight}
          disabled={month.slice(0, size) >= span.last.slice(0, size)}
          onPress={() => turn(1)}
        />
        {end}
      </View>
    </View>
  )
}

/** The weekdays' letters, then the days of one month. */
function Days({
  month,
  value,
  today,
  bounds,
  onPick,
}: {
  month: string
  value: string
  today: string
  bounds: DayBounds
  onPick: (day: string) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {WEEKDAYS.map((letter, index) => (
        <View
          // Two days start with M: their place names them.
          key={index}
          accessible={false}
          style={{ width: WEEK, height: HEADS, alignItems: 'center' }}
        >
          <T
            size={14}
            weight={600}
            color={theme.muted}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {letter}
          </T>
        </View>
      ))}
      {monthCells(month).map((day, index) =>
        day === null ? (
          <View key={index} style={{ width: WEEK, height: CELL }} />
        ) : (
          <Day
            key={day}
            day={day}
            chosen={day === value}
            isToday={day === today}
            disabled={!canPickDay(day, bounds)}
            onPick={onPick}
          />
        ),
      )}
    </View>
  )
}

function Day({
  day,
  chosen,
  isToday,
  disabled,
  onPick,
}: {
  day: string
  chosen: boolean
  isToday: boolean
  disabled: boolean
  onPick: (day: string) => void
}) {
  const theme = useTheme()
  const ink = isToday ? theme.primary : theme.foreground
  return (
    <Press
      sink={0.88}
      disabled={disabled}
      accessibilityLabel={`${formatDay(day)}${isToday ? ', aujourd’hui' : ''}`}
      accessibilityState={{ selected: chosen, disabled }}
      onPress={() => {
        haptic.choice()
        onPick(day)
      }}
      style={{
        width: WEEK,
        height: CELL,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          // Round in a narrower cell too: a `DayRow` at 320 points.
          width: '100%',
          maxWidth: DISC,
          aspectRatio: 1,
          borderRadius: DISC / 2,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
          backgroundColor: chosen ? theme.primary : 'transparent',
        }}
      >
        <T
          size={19}
          weight={chosen || isToday ? 700 : 600}
          tabular
          maxFontSizeMultiplier={TIGHT_TEXT}
          color={chosen ? theme.onPrimary : ink}
        >
          {dayNumber(day)}
        </T>
        {isToday && !chosen && (
          <View
            style={{
              position: 'absolute',
              bottom: 4,
              width: 5,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: ink,
            }}
          />
        )}
      </View>
    </Press>
  )
}
