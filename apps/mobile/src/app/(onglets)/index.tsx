import { defaultElements, shownElements } from '@capi/shared/dashboard'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  FileUp,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
} from 'lucide-react-native'
import { View } from 'react-native'
import { BalancesSection } from '#/home/Balances'
import { BudgetsSection } from '#/home/Budgets'
import { EnvelopesSection } from '#/home/Envelopes'
import { InvestmentsSection } from '#/home/Investments'
import { MonthSection } from '#/home/Month'
import { NetWorthSection } from '#/home/NetWorth'
import { openEditor, openPage } from '#/home/open'
import { OwedSection } from '#/home/Owed'
import { UpcomingSection } from '#/home/Upcoming'
import { dayNumber, longDay, shortMonth, weekday } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { layoutQuery, overviewQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { T } from '#/ui/T'

function openAdd(categoryId: string) {
  haptic.open()
  router.push({ pathname: '/ajouter', params: { categoryId } })
}

/**
 * The dashboard, read in a few seconds each time the app opens: the
 * elements chosen in « Personnaliser », in their order. It follows today,
 * not a month, and stays calm: what waits is counted on Menu (« À faire »).
 */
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

  const ready = overview.data && !layout.isPending
  return (
    <Screen>
      <Header />
      {!ready && <Skeleton />}
      {ready && overview.data.accounts.length === 0 && <NoAccount />}
      {ready && overview.data.accounts.length > 0 && (
        <>
          {/* A layout that fails to load leaves today's dashboard. */}
          {shownElements(layout.data?.widgets ?? defaultElements(), isOn).map(
            (widget) => (
              <Section
                key={widget.type}
                widget={widget}
                overview={overview.data}
              />
            ),
          )}
          {layout.data && (
            <Button
              kind="quiet"
              icon={SlidersHorizontal}
              label="Personnaliser"
              onPress={() => openEditor()}
            />
          )}
        </>
      )}
    </Screen>
  )
}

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
    case 'upcoming_debits':
      return <UpcomingSection widget={widget} />
    case 'balances':
      return <BalancesSection widget={widget} overview={overview} />
    case 'net_worth':
      return <NetWorthSection widget={widget} overview={overview} />
    case 'owed':
      return <OwedSection widget={widget} />
    case 'envelopes':
      return <EnvelopesSection widget={widget} />
    case 'investments':
      return <InvestmentsSection widget={widget} />
    default:
      return null
  }
}

/** Nothing to read yet: a statement or an account starts it. */
function NoAccount() {
  return (
    <EmptyState icon={LayoutDashboard} title="Pas encore de compte">
      <Button
        icon={FileUp}
        label="Importer un relevé"
        onPress={() => openPage('/import')}
      />
      <Button
        kind="quiet"
        icon={Plus}
        label="Ajouter un compte"
        onPress={() => openPage('/accounts')}
      />
    </EmptyState>
  )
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
          accessible
          accessibilityLabel={longDay(day)}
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
