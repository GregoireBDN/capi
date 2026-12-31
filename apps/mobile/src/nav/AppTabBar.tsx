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
import { useWaitingDocuments } from '#/filing/waiting'
import { haptic } from '#/lib/haptics'
import { isSettingsPage } from '#/lib/pages'
import { isExample } from '#/lib/example'
import { reviewCountQuery, todosQuery, useMe } from '#/lib/queries'
import { TabBar } from '#/ui/TabBar'
import { useTabBarSwapped } from './bar-swap'
import { pagesOverMenu } from './menu-under'
import type { Place } from '#/ui/TabBar'

/** The four places by the name of their route, and what waits in them. */
function usePlaces(): Place[] {
  const review = useQuery(reviewCountQuery).data?.count
  const documents = useWaitingDocuments().length
  const todos = (useQuery(todosQuery).data?.todos.length ?? 0) + documents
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

/** The tab that holds the Menu and every page opened from it. */
const MENU_TAB = '(menu)'

/** The place a page belongs to, wherever the stack holds it. */
function placeOf(pathname: string, route: string): string | null {
  if (pathname.startsWith('/shared-budgets')) return 'budget'
  // Réglages is the header's wheel, in no place of the bar.
  return isSettingsPage(pathname) ? null : route
}

export function AppTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets()
  const current = state.routes[state.index]
  const pathname = usePathname()
  const places = usePlaces()
  const swapped = useTabBarSwapped()
  const example = isExample(useMe().data)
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
    // « Menu » always opens the Menu, never the page left open over it.
    if (name === MENU_TAB) {
      const { navigation } = descriptors[route.key]
      const stack = navigation
        .getState()
        .routes.find((own) => own.key === route.key)?.state
      if (stack?.key && pagesOverMenu(stack))
        navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key })
    }
    navigateToTab(route.key)
  }
  // A page drew its own bar there: a selection's.
  if (swapped) return null
  return (
    <TabBar
      places={places}
      current={placeOf(pathname, current.name)}
      safeBottom={bottom}
      onPlace={go}
      // Nothing is added while looking at the example (#1538).
      onAdd={
        example
          ? undefined
          : () => {
              haptic.open()
              router.push('/ajouter')
            }
      }
    />
  )
}
