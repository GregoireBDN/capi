import { defaultElements, shownElements } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  FileUp,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
} from 'lucide-react-native'
import { View } from 'react-native'
import { SyncKey } from '#/bank/SyncKey'
import { BalancesSection } from '#/home/Balances'
import { BudgetsSection } from '#/home/Budgets'
import { HomeHeader } from '#/home/HomeHeader'
import { EnvelopesSection } from '#/home/Envelopes'
import { InvestmentsSection } from '#/home/Investments'
import { MonthSection } from '#/home/Month'
import { NetWorthSection } from '#/home/NetWorth'
import { openEditor, openPage } from '#/home/open'
import { OwedSection } from '#/home/Owed'
import { UpcomingSection } from '#/home/Upcoming'
import { haptic } from '#/lib/haptics'
import { useHeadField } from '#/lib/head-figure'
import { layoutQuery, overviewQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { Screen } from '#/nav/Screen'
import { AskCapiKey } from '#/search/AskField'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { radii } from '#/lib/tokens'

function openAdd(categoryId: string) {
  haptic.open()
  router.push({ pathname: '/ajouter', params: { categoryId } })
}

/**
 * The dashboard, read in a few seconds each time the app opens: the
 * elements chosen in « Personnaliser », in their order, under what the
 * banks brought (#1831). It follows today,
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
  // A layout that fails to load leaves today's dashboard.
  const shown = shownElements(layout.data?.widgets ?? defaultElements(), isOn)
  return (
    <Screen>
      <HomeHeader />
      <AskCapi />
      {!ready && <Skeleton />}
      {ready && overview.data.accounts.length === 0 && <NoAccount />}
      {ready && overview.data.accounts.length > 0 && (
        <>
          <SyncKey />
          {shown.map((widget) => (
            <Section
              key={widget.type}
              widget={widget}
              shown={shown}
              overview={overview.data}
            />
          ))}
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

/** The way to the assistant and the search, which joins the header. */
function AskCapi() {
  const ref = useHeadField()
  return (
    <View ref={ref} collapsable={false}>
      <AskCapiKey />
    </View>
  )
}

function Section({
  widget,
  shown,
  overview,
}: {
  widget: DashboardWidgetDto
  /** The elements drawn on the dashboard. */
  shown: readonly DashboardWidgetDto[]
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
      return (
        <BalancesSection widget={widget} shown={shown} overview={overview} />
      )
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

function Skeleton() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[0, 1, 2, 3].map((row) => (
        <View
          key={row}
          style={{
            height: 66,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}
