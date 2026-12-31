import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useCallback } from 'react'
import { View } from 'react-native'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { queryClient, signOut, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { leaveSettings } from '#/nav/settings-way'
import { AccountDisc } from '#/settings/AccountDisc'
import { pushHereQuery } from '#/notifications/queries'
import { SettingsBlocks } from '#/settings/SettingsBlocks'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const askSignOut = () =>
  ask({
    title: 'Se déconnecter ?',
    about: 'Tu devras te reconnecter pour revoir tes comptes.',
    action: 'Se déconnecter',
    cancel: 'Annuler',
    run: () => void signOut(),
  })

/**
 * Réglages (#1347, #1643), the web page's own list: the user on top, then
 * blocks of rows, one colour each. The admin account holds no money (#704):
 * its account (the theme in it, #1858) and its security alone.
 */
export default function SettingsPage() {
  const theme = useTheme()
  const me = useMe().data
  const push = useQuery(pushHereQuery(me?.id)).data
  // Notifications are allowed or refused in the iPhone's own settings.
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({
        queryKey: ['notifications', 'here'],
      })
    }, []),
  )
  return (
    <Screen>
      <PageHeader
        title="Réglages"
        icon={Settings}
        back={{ label: 'la page d’avant', href: '/', go: leaveSettings }}
      />
      <View style={{ gap: 18 }}>
        {me && (
          <Row
            card
            leading={<AccountDisc name={me.name} size={54} />}
            title={me.name}
            subtitle={me.email}
            onPress={() => {
              haptic.open()
              router.push('/settings/account')
            }}
          />
        )}
        <SettingsBlocks push={push?.state} />
        <Card>
          <Press
            sink={0.98}
            onPress={askSignOut}
            style={{
              minHeight: 56,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T weight={600} color={theme.destructive}>
              Se déconnecter
            </T>
          </Press>
        </Card>
      </View>
    </Screen>
  )
}
