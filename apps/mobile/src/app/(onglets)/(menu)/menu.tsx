import { initials } from '@capi/shared/initials'
import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { LayoutGrid, ListChecks, Shapes } from 'lucide-react-native'
import { useCallback } from 'react'
import { View } from 'react-native'
import { GALLERY } from '#/lib/gallery'
import { haptic } from '#/lib/haptics'
import { menuTiles } from '#/lib/pages'
import {
  modulesQuery,
  owedQuery,
  queryClient,
  todosQuery,
  useMe,
  useModules,
} from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { CountBadge } from '#/ui/CountBadge'
import { Disc } from '#/ui/Disc'
import { NavTile } from '#/ui/NavTile'
import { Row } from '#/ui/Row'

function open(path: string) {
  haptic.open()
  router.push(path)
}

/** What has no place in the tab bar, one tile a page. */
export default function Menu() {
  const theme = useTheme()
  const me = useMe().data
  const isOn = useModules()
  const owed = useQuery({ ...owedQuery, enabled: isOn('shared-expenses') }).data
  const waiting = useQuery(todosQuery).data?.todos.length ?? 0
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries(modulesQuery)
    }, []),
  )
  return (
    <Screen>
      <PageHeader title="Menu" icon={LayoutGrid} />
      <View style={{ gap: 11 }}>
        <Row
          card
          leading={
            <Disc
              letters={initials(me?.name ?? '')}
              color={theme.primary}
              solid
              size={40}
            />
          }
          title={me?.name ?? 'Moi'}
          subtitle="Réglages · Apparence"
          onPress={() => open('/settings')}
        />
        {waiting > 0 && (
          <Row
            card
            leading={<Disc icon={ListChecks} color={theme.primary} size={40} />}
            title="À faire"
            trailing={<CountBadge value={waiting} />}
            onPress={() => open('/todo')}
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -6 }}>
        {menuTiles(isOn).map(({ path, label, tone }) => (
          <View key={path} style={{ width: '50%', padding: 6 }}>
            <NavTile
              icon={PAGE_ICONS[path]}
              label={label}
              tone={tone}
              dot={
                path === '/owed' && (owed?.owedToMe.totalCents ?? 0) > 0
                  ? 'on me doit de l’argent'
                  : undefined
              }
              onPress={() => open(path)}
            />
          </View>
        ))}
      </View>
      {GALLERY && (
        <Button
          kind="quiet"
          icon={Shapes}
          label="Galerie"
          onPress={() => open('/galerie')}
        />
      )}
    </Screen>
  )
}
