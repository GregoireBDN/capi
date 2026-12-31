import { currentDay } from '@capi/shared/calendar'
import { COMPARISON_TINTS } from '@capi/shared/source-comparison'
import { YEAR_BAR_STAYS_MS, yearBars } from '@capi/shared/statement-year'
import type { YearBar } from '@capi/shared/statement-year'
import { formatShortDay } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { statementYearQuery } from './queries'
import { YearBars } from './YearBars'
import { radii } from '#/lib/tokens'

/** A phone this narrow gets a smaller figure and less room at the sides. */
const NARROW = 360

/** « 20 déc. » as large as can be; with its year it takes more room. */
function figureSize(length: number, narrow: boolean): number {
  if (length <= 8) return narrow ? 54 : 62
  return narrow ? 36 : 42
}

/**
 * The day of the last operation over the year's bars. While a month is
 * touched, its operations take the day's place.
 */
function DayAndYear({ day, bars }: { day: string; bars: readonly YearBar[] }) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const [chosen, setChosen] = useState<number | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  const choose = useCallback((index: number) => {
    clearTimeout(leaving.current)
    setChosen(index)
  }, [])
  const letGo = useCallback(() => {
    clearTimeout(leaving.current)
    leaving.current = setTimeout(() => setChosen(null), YEAR_BAR_STAYS_MS)
  }, [])
  const month = chosen === null ? undefined : bars.at(chosen)
  return (
    <View>
      <View accessible>
        <T
          size={figureSize(day.length, narrow)}
          weight="figure"
          numberOfLines={1}
          adjustsFontSizeToFit
          allowFontScaling={false}
        >
          {month ? month.operations : day}
        </T>
        <T size={17} numberOfLines={1} color={theme.muted}>
          {month ? month.words : 'Dernière opération'}
        </T>
      </View>
      {bars.length > 0 && (
        <YearBars
          bars={bars}
          chosen={chosen}
          onChoose={choose}
          onLetGo={letGo}
        />
      )}
    </View>
  )
}

/**
 * The top of Relevés (the owner's « L'année dans la carte », #1650), the
 * web's own: the bank and its « Mettre à jour », the day of the last
 * operation, then the year. Nothing yet, and no bank to connect: no card.
 */
export function YearCard({
  bank,
  waits,
}: {
  /** The banks and their « Mettre à jour »; null with none to connect. */
  bank: ReactNode
  /** Whether there is a bank is still being read. */
  waits: boolean
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const year = useQuery(statementYearQuery)
  if (waits || year.isPending)
    return (
      <View
        accessibilityLabel="Chargement"
        style={{
          height: 270,
          borderRadius: radii.card,
          backgroundColor: theme.skeleton,
        }}
      />
    )
  const last = year.data?.lastOperation
  if (!bank && !last) return null
  const day = last && formatShortDay(last, currentDay().slice(0, 4))
  const bars = yearBars(year.data?.months ?? [])
  return (
    <View
      style={{
        gap: 12,
        overflow: 'hidden',
        borderRadius: 30,
        paddingTop: 18,
        paddingBottom: day && bars.length > 0 ? 0 : 18,
        paddingHorizontal: narrow ? 14 : 18,
        backgroundColor: mix(
          theme.primary,
          theme.card,
          COMPARISON_TINTS.card / 100,
        ),
      }}
    >
      {bank}
      {day && <DayAndYear day={day} bars={bars} />}
    </View>
  )
}
