import { currentDay } from '@capi/shared/calendar'
import { COMPARISON_TINTS } from '@capi/shared/source-comparison'
import { yearBars } from '@capi/shared/statement-year'
import { formatShortDay } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { statementYearQuery } from './queries'
import { YearBars } from './YearBars'

/** A phone this narrow gets a smaller figure and less room at the sides. */
const NARROW = 360

/** « 20 déc. » as large as can be; with its year it takes more room. */
function figureSize(length: number, narrow: boolean): number {
  if (length <= 8) return narrow ? 54 : 62
  return narrow ? 36 : 42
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
          borderRadius: 30,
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
      {day && (
        <View>
          <View accessible>
            <T
              size={figureSize(day.length, narrow)}
              weight="figure"
              numberOfLines={1}
              adjustsFontSizeToFit
              allowFontScaling={false}
            >
              {day}
            </T>
            <T size={17} color={theme.muted}>
              Dernière opération
            </T>
          </View>
          {bars.length > 0 && <YearBars bars={bars} />}
        </View>
      )}
    </View>
  )
}
