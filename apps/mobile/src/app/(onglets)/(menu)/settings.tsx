import { ExternalLink, LogOut, Settings } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { chooseTheme, signOut, useMe } from '#/lib/queries'
import type { ThemeChoice } from '#/lib/device'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ThemeTiles } from '#/nav/ThemeTiles'
import { Button } from '#/ui/Button'
import { SectionTitle } from '#/ui/SectionTitle'
import { toast } from '#/ui/Toast'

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

/** The theme and the way out; the other settings are still on the web. */
export default function SettingsPage() {
  const saved = useMe().data?.theme ?? 'auto'
  const [chosen, setChosen] = useState<ThemeChoice>(saved)
  const choose = (theme: ThemeChoice) => {
    setChosen(theme)
    chooseTheme(theme).catch(() => {
      haptic.refused()
      toast({ text: 'Thème gardé sur ce téléphone seulement' })
    })
  }
  return (
    <Screen>
      <PageHeader
        title="Réglages"
        icon={Settings}
        back={{ label: 'Menu', href: '/menu' }}
      />
      <View style={{ gap: 11 }}>
        <SectionTitle>Apparence</SectionTitle>
        <ThemeTiles value={chosen} onChange={choose} />
      </View>
      <View style={{ gap: 11 }}>
        <Button
          kind="quiet"
          icon={ExternalLink}
          label="Autres réglages"
          onPress={() => openWeb('/settings')}
        />
        <Button
          kind="danger"
          icon={LogOut}
          label="Se déconnecter"
          onPress={confirmSignOut}
        />
      </View>
    </Screen>
  )
}
