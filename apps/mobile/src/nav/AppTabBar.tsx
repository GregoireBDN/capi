import { useQuery } from '@tanstack/react-query'
import { router, usePathname } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import {
  ArrowRightLeft,
  ChartPie,
  House,
  LayoutGrid,
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { reviewCountQuery, todosQuery } from '#/lib/queries'
import { TabBar } from '#/ui/TabBar'
import { useTabBarSwapped } from './bar-swap'
import type { Place } from '#/ui/TabBar'

/** The four places by the name of their route, and what waits in them. */
function usePlaces(): Place[] {
  const review = useQuery(reviewCountQuery).data?.count
  const todos = useQuery(todosQuery).data?.todos.length
  return [
    { key: 'index', label: 'Accueil', icon: House },
    { key: 'budget', label: 'Budget', icon: ChartPie },
    {
      key: 'transactions',
      label: 'Opérations',
      icon: ArrowRightLeft,
      count: review,
      countLabel: 'à revoir',
    },
    {
      key: '(menu)',
      label: 'Menu',
      icon: LayoutGrid,
      count: todos,
      countLabel: 'à faire',
    },
  ]
}

export function AppTabBar({
  state,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets()
  const current = state.routes[state.index]
  const pathname = usePathname()
  const places = usePlaces()
  const swapped = useTabBarSwapped()
  const go = (name: string) => {
    const route = state.routes.find((own) => own.name === name)
    if (!route) return
    // On the current tab, this alone goes back to its first page or its top.
    const event = emitter.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    })
    if (route.key === current.key || event.defaultPrevented) return
    haptic.choice()
    navigateToTab(route.key)
  }
  // A page drew its own bar there: a selection's.
  if (swapped) return null
  return (
    <TabBar
      places={places}
      // A shared budget's page belongs to Budget, wherever the stack holds it.
      current={pathname.startsWith('/shared-budgets') ? 'budget' : current.name}
      safeBottom={bottom}
      onPlace={go}
      onAdd={() => {
        haptic.open()
        router.push('/ajouter')
      }}
    />
  )
}
