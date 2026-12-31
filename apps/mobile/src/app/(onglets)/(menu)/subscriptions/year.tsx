import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CalendarRange } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { currentDay, formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import { SECTION_TONES } from '@capi/shared/tones'
import { monthParts, yearAhead } from '@capi/shared/year-ahead'
import type { YearAhead, YearAheadMonth } from '@capi/shared/year-ahead'
import type { RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Mark } from '#/subscriptions/Mark'
import { itemsQuery } from '#/subscriptions/queries'
import { toneOf } from '#/subscriptions/sections'
import { BigFigure } from '#/ui/BigFigure'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { SetAside } from '#/subscriptions/SetAside'
import { YearCalendar } from '#/ui/YearCalendar'
import { radii } from '#/lib/tokens'

/** « à payer en 2027 », or up to its last month when it spans two years. */
function periodLabel(months: readonly YearAheadMonth[]): string {
  const first = months[0].month
  const last = months[months.length - 1].month
  return first.slice(0, 4) === last.slice(0, 4)
    ? `à payer en ${last.slice(0, 4)}`
    : `à payer d’ici ${formatMonth(last).toLocaleLowerCase('fr')}`
}

/**
 * « L'année qui vient » (#1250): what the quarterly, yearly and prepaid
 * charges will ask for over the next twelve months, a ring per month; the
 * charges of the month tapped under the calendar.
 */
function YearAheadPage() {
  const theme = useTheme()
  const today = currentDay()
  const list = useQuery(itemsQuery)
  if (list.isError && !list.data)
    return (
      <LoadError
        error={list.error}
        busy={list.isFetching}
        onRetry={() => void list.refetch()}
      />
    )
  const year = list.data ? yearAhead(list.data, today) : null
  return (
    <Screen>
      <PageHeader
        title="L’année qui vient"
        icon={CalendarRange}
        back={{ label: 'Abonnements', href: '/subscriptions' }}
      />
      {!year && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 300,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {year &&
        (year.totalCents === 0 ? (
          <EmptyState
            icon={CalendarRange}
            color={theme.primary}
            title="Pas de grosse échéance"
          />
        ) : (
          <Year year={year} />
        ))}
    </Screen>
  )
}

function Year({ year }: { year: YearAhead<RecurringItemDto> }) {
  const theme = useTheme()
  // The month a line of Abonnements led to (#1878).
  const { month: asked } = useLocalSearchParams<{ month?: string }>()
  const [chosen, setChosen] = useState(asked)
  const charged = year.months.filter((month) => month.totalCents > 0)
  // The next month with a charge, until another one is tapped.
  const shown = charged.find(({ month }) => month === chosen) ?? charged[0]
  return (
    <>
      <BigFigure
        value={formatWholeEuros(year.totalCents)}
        label={periodLabel(year.months)}
      />
      <YearCalendar
        ringTotal={Math.max(1, ...year.months.map((m) => m.totalCents))}
        months={year.months.map(({ month, totalCents, charges }) => {
          const empty = totalCents === 0
          return {
            month,
            label: `${formatMonth(month)} : ${empty ? 'rien' : formatWholeEuros(totalCents)}`,
            amount: empty ? undefined : formatWholeEuros(totalCents),
            ring: monthParts({ charges }).map(({ key, value }) => ({
              value,
              color: theme[SECTION_TONES[key]],
            })),
            empty,
            disabled: empty,
            chosen: shown.month === month,
            onPress: () => setChosen(month),
          }
        })}
      />
      <SetAside year={year} />
      <View style={{ gap: 11 }}>
        <SectionTitle>{formatMonth(shown.month)}</SectionTitle>
        {shown.charges.map(({ item, date, amountCents }) => (
          <Row
            key={`${item.id}-${date}`}
            card
            leading={<Mark item={item} color={theme[toneOf(item)]} />}
            title={item.name}
            subtitle={formatDayMonth(date, date)}
            amount={formatWholeEuros(amountCents)}
            onPress={() => {
              haptic.open()
              router.push({ pathname: '/abonnement', params: { id: item.id } })
            }}
          />
        ))}
      </View>
    </>
  )
}

export default function YearAheadRoute() {
  return (
    <Gated path="/subscriptions">
      <YearAheadPage />
    </Gated>
  )
}
