import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { LayoutGrid, ListChecks, Shapes } from 'lucide-react-native'
import { useCallback } from 'react'
import { View } from 'react-native'
import { isExample } from '#/lib/example'
import { GALLERY } from '#/lib/gallery'
import { useWaitingDocuments } from '#/filing/waiting'
import { haptic } from '#/lib/haptics'
import { menuRows } from '#/lib/pages'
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
import { AccountDisc } from '#/settings/AccountDisc'
import { Disc } from '#/ui/Disc'
import { NavRow } from '#/ui/NavRow'
import { Row } from '#/ui/Row'

function open(path: string) {
  haptic.open()
  router.push(path)
}

/** What has no place in the tab bar, one row a page. */
export default function Menu() {
  const theme = useTheme()
  const me = useMe().data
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
      <View style={{ gap: 11 }}>
        {/* None in « Voir un exemple » (#1538): the settings are the
            user's own. */}
        {!isExample(me) && (
          <Row
            card
            leading={<AccountDisc name={me?.name ?? ''} size={40} />}
            title={me?.name ?? 'Moi'}
            subtitle="Réglages · Apparence"
            onPress={() => open('/settings')}
          />
        )}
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
      <View style={{ gap: 10 }}>
        {menuRows(isOn).map(({ path, label, tone }) => (
          <NavRow
            key={path}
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
