import { useQuery } from '@tanstack/react-query'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { router } from 'expo-router'
import { LogOut, Plus, Shapes } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BalancesSection } from '#/home/Balances'
import { BudgetsSection } from '#/home/Budgets'
import { MonthSection } from '#/home/Month'
import { NetWorthSection } from '#/home/NetWorth'
import { currentDay } from '@capi/shared/calendar'
import { dayNumber, shortMonth, weekday } from '#/lib/days'
import { GALLERY } from '#/lib/gallery'
import { haptic } from '#/lib/haptics'
import { layoutQuery, overviewQuery, refreshAll, signOut } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { Toaster } from '#/ui/Toast'

function openAdd(categoryId?: string) {
  haptic.open()
  router.push({
    pathname: '/ajouter',
    params: categoryId ? { categoryId } : {},
  })
}

function confirmSignOut() {
  haptic.key()
  if (Platform.OS === 'web') return void signOut()
  Alert.alert('Se déconnecter ?', undefined, [
    { text: 'Annuler', style: 'cancel' },
    {
      text: 'Se déconnecter',
      style: 'destructive',
      onPress: () => void signOut(),
    },
  ])
}

/** The dashboard in the order chosen on the web app. */
export default function Home() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const layout = useQuery(layoutQuery)
  const overview = useQuery(overviewQuery)
  const [pulling, setPulling] = useState(false)

  if (overview.isError && !overview.data)
    return (
      <LoadError
        error={overview.error}
        busy={overview.isFetching}
        onRetry={() => void overview.refetch()}
      />
    )

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 110,
          gap: 34,
        }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            tintColor={theme.primary}
            progressViewOffset={insets.top}
            onRefresh={() => {
              haptic.key()
              setPulling(true)
              void refreshAll().finally(() => setPulling(false))
            }}
          />
        }
      >
        <Header />
        {overview.data && layout.data ? (
          layout.data.widgets
            .filter((widget) => !widget.hidden)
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
        {GALLERY && (
          <Button
            kind="quiet"
            icon={Shapes}
            label="Galerie"
            onPress={() => router.push('/galerie')}
          />
        )}
      </ScrollView>
      <AddKey />
      <Toaster />
    </View>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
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
      <View style={{ flex: 1 }}>
        <T size={27} weight={600} accessibilityRole="header" numberOfLines={1}>
          Tableau de bord
        </T>
        <T weight={600} color={theme.primary}>
          {weekday(day)}
        </T>
      </View>
      <RoundKey
        kind="card"
        label="Se déconnecter"
        icon={LogOut}
        onPress={confirmSignOut}
      />
    </View>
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

const KEY = 68

/** « + » in the iPhone's own glass where it has it (iOS 26), solid before. */
function AddKey() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const glass = Platform.OS === 'ios' && isLiquidGlassAvailable()
  const round = {
    width: KEY,
    height: KEY,
    borderRadius: KEY / 2,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  }
  const plus = <Plus size={30} color={theme.onPrimary} strokeWidth={2.4} />
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: Math.max(bottom, 16),
        alignItems: 'center',
      }}
    >
      <Press
        sink={glass ? 1 : 0.92}
        accessibilityLabel="Ajouter une dépense"
        onPress={() => openAdd()}
      >
        {glass ? (
          <GlassView isInteractive tintColor={theme.primary} style={round}>
            {plus}
          </GlassView>
        ) : (
          <View
            style={[
              round,
              {
                backgroundColor: theme.primary,
                boxShadow: theme.floating,
              },
            ]}
          >
            {plus}
          </View>
        )}
      </Press>
    </View>
  )
}
