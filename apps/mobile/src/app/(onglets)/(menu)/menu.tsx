import { menuBlocks, menuLook, TODO_LOOK } from '@capi/shared/menu-list'
import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { LayoutGrid, Shapes } from 'lucide-react-native'
import { useCallback } from 'react'
import { View } from 'react-native'
import { GALLERY } from '#/lib/gallery'
import { useWaitingDocuments } from '#/filing/waiting'
import { haptic } from '#/lib/haptics'
import { menuRows } from '#/lib/pages'
import {
  modulesQuery,
  owedQuery,
  queryClient,
  todosQuery,
  useModules,
} from '#/lib/queries'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { CountBadge } from '#/ui/CountBadge'
import { NavBlock, NavRow } from '#/ui/NavRow'

function open(path: string) {
  haptic.open()
  router.push(path)
}

/** What has no place in the tab bar, in blocks like Réglages (#1934). */
export default function Menu() {
  const isOn = useModules()
  const owed = useQuery({ ...owedQuery, enabled: isOn('shared-expenses') }).data
  const documents = useWaitingDocuments().length
  const waiting = (useQuery(todosQuery).data?.todos.length ?? 0) + documents
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries(modulesQuery)
    }, []),
  )
  return (
    <Screen>
      <PageHeader title="Menu" icon={LayoutGrid} />
      <View style={{ gap: 13 }}>
        {waiting > 0 && (
          <NavBlock label="À faire">
            <NavRow
              {...TODO_LOOK}
              label="À faire"
              end={<CountBadge value={waiting} />}
              onPress={() => open('/todo')}
            />
          </NavBlock>
        )}
        {menuBlocks(menuRows(isOn), ({ path }) => path).map((block) => (
          <NavBlock key={block.label} label={block.label}>
            {block.items.map(({ path, label }) => (
              <NavRow
                key={path}
                {...menuLook(path)}
                label={label}
                dot={
                  path === '/owed' && (owed?.owedToMe.totalCents ?? 0) > 0
                    ? 'on me doit de l’argent'
                    : undefined
                }
                onPress={() => open(path)}
              />
            ))}
          </NavBlock>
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
