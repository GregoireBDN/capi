import { moduleOfDashboardCard } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { View } from 'react-native'
import { BalancesSection } from '#/home/Balances'
import { BudgetsSection } from '#/home/Budgets'
import { MonthSection } from '#/home/Month'
import { NetWorthSection } from '#/home/NetWorth'
import { currentDay } from '@capi/shared/calendar'
import { dayNumber, shortMonth, weekday } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import type { IsOn } from '#/lib/pages'
import { layoutQuery, overviewQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { LoadError } from '#/ui/LoadError'
import { T } from '#/ui/T'

function openAdd(categoryId: string) {
  haptic.open()
  router.push({ pathname: '/ajouter', params: { categoryId } })
}

/** A switched-off module's card leaves the page; its figures keep counting. */
function isCardOn(type: string, isOn: IsOn) {
  const id = moduleOfDashboardCard(type)
  return id === undefined || isOn(id)
}

/** The dashboard in the order chosen on the web app. */
export default function Home() {
  const isOn = useModules()
  const layout = useQuery(layoutQuery)
  const overview = useQuery(overviewQuery)

  if (overview.isError && !overview.data)
    return (
      <LoadError
        error={overview.error}
        busy={overview.isFetching}
        onRetry={() => void overview.refetch()}
      />
    )

  return (
    <Screen>
      <Header />
      {overview.data && layout.data ? (
        layout.data.widgets
          .filter(({ type, hidden }) => !hidden && isCardOn(type, isOn))
          .map((widget) => (
            <Section
              key={widget.type}
              widget={widget}
              overview={overview.data}
            />
          ))
      ) : (
        <Skeleton />
      )}
    </Screen>
  )
}

/** The elements the trial draws; the others are left out. */
function Section({
  widget,
  overview,
}: {
  widget: DashboardWidgetDto
  overview: DashboardOverviewDto
}) {
  switch (widget.type) {
    case 'tracked_budgets':
      return <BudgetsSection widget={widget} onAdd={openAdd} />
    case 'month_flows':
      return <MonthSection overview={overview} />
    case 'balances':
      return <BalancesSection widget={widget} overview={overview} />
    case 'net_worth':
      return <NetWorthSection widget={widget} overview={overview} />
    default:
      return null
  }
}

function Header() {
  const theme = useTheme()
  const day = currentDay()
  return (
    <PageHeader
      title="Tableau de bord"
      subtitle={weekday(day)}
      picture={
        <View
          style={{
            width: 66,
            borderRadius: 22,
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
            overflow: 'hidden',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              alignSelf: 'stretch',
              alignItems: 'center',
              paddingVertical: 4,
              backgroundColor: theme.primary,
            }}
          >
            <T size={13} weight={700} color={theme.onPrimary}>
              {shortMonth(day).toUpperCase()}
            </T>
          </View>
          <T size={26} weight={700} style={{ paddingVertical: 8 }}>
            {dayNumber(day)}
          </T>
        </View>
      }
    />
  )
}

function Skeleton() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[0, 1, 2, 3].map((row) => (
        <View
          key={row}
          style={{
            height: 66,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}
