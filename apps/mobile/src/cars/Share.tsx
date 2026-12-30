import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Fuel } from 'lucide-react-native'
import { Alert, Platform } from 'react-native'
import type { FuelShareDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { openPage } from '#/owed/open'
import { SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { CarCards } from './CarCards'
import { change } from './change'
import { Mode } from './Mode'
import { openFills } from './open'
import { removeFuelShare } from './queries'
import { LINE, Tile } from './Tile'
import { Who } from './Who'

/**
 * Voitures (#963; the owner's « Une question, puis les voitures »,
 * 2026-12-30, #1818: « pas l'impression que ce soit un réglage »): a page of
 * settings, so no month, no pot, no amount. « Comment partager ? » on top,
 * answered on the page; then the cars; then with whom and which categories
 * are fills; « Arrêter le partage » last. A month's fuel is read on the
 * person's page of Dépenses partagées.
 */
export function Share({ share }: { share: FuelShareDto }) {
  return (
    <>
      <SettingsSection title="Comment partager ?">
        <Mode share={share} />
      </SettingsSection>
      <SettingsSection title="Voitures">
        <CarCards share={share} />
      </SettingsSection>
      <SettingsSection title="Avec">
        <Links share={share} />
      </SettingsSection>
      <Stop share={share} />
    </>
  )
}

/** Who it is shared with (their page) and which categories are fills. */
function Links({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const names = (categories.data ?? [])
    .filter((category) => share.categoryIds.includes(category.id))
    .map((category) => category.name)
  const fills = names.join(', ')
  return (
    <Card style={{ padding: 4, gap: 2 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`${share.contactName}, dépenses partagées`}
        onPress={() => openPage(`/owed/${share.contactId}`)}
        style={LINE}
      >
        <Who driver="contact" name={share.contactName} size={34} />
        <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {share.contactName}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
      <Press
        sink={0.98}
        accessibilityLabel={`Pleins, ${fills}`}
        onPress={() => openFills(share.id)}
        style={LINE}
      >
        <Tile icon={Fuel} color={theme.chart2} />
        <T weight={500}>Pleins</T>
        <T
          size={17}
          color={theme.muted}
          numberOfLines={1}
          style={{ flex: 1, textAlign: 'right' }}
        >
          {fills}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}

/** « Arrêter le partage », asked first: the months shared out stay. */
function Stop({ share }: { share: FuelShareDto }) {
  const stop = () => void change(() => removeFuelShare(share.id))
  return (
    <Button
      kind="danger"
      label="Arrêter le partage"
      onPress={() => {
        haptic.key()
        // A browser has no such question: that build is for screenshots only.
        if (Platform.OS === 'web') return stop()
        Alert.alert('Arrêter le partage ?', 'Les mois déjà partagés restent.', [
          { text: 'Garder', style: 'cancel' },
          { text: 'Arrêter', style: 'destructive', onPress: stop },
        ])
      }}
    />
  )
}
