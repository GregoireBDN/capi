import { router } from 'expo-router'
import {
  Car,
  ChevronRight,
  ExternalLink,
  ListFilter,
  LockKeyhole,
  LogOut,
  ScanFace,
  Settings,
  Tags,
} from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import {
  chooseTheme,
  signOut,
  useDataLocked,
  useMe,
  useModules,
} from '#/lib/queries'
import { jar } from '#/lib/api-client'
import { locksWithFaceId, setLocksWithFaceId } from '#/lib/device'
import type { ThemeChoice } from '#/lib/device'
import { askOwner, canAskOwner } from '#/lib/face-id'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ThemeTiles } from '#/nav/ThemeTiles'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { SettingRow, SwitchRow, ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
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

/** Face ID at the door, and the data key when this session lacks it. */
function Security() {
  const theme = useTheme()
  const locked = useDataLocked()
  const [faceId, setFaceId] = useState(locksWithFaceId)
  const change = async (on: boolean) => {
    if (!(await canAskOwner()))
      return toast({ text: 'Ajoute d’abord un code à ton iPhone' })
    // Whoever holds the open phone does not take the lock off.
    if (!(await askOwner())) return
    setLocksWithFaceId(on)
    setFaceId(on)
  }
  if (!jar && !locked) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Sécurité</SectionTitle>
      <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
        {jar && (
          <SwitchRow
            icon={ScanFace}
            color={theme.chart3}
            label="Verrouiller avec Face ID"
            value={faceId}
            onChange={(on) => void change(on)}
          />
        )}
        {locked && (
          <Press
            accessibilityLabel="Ouvrir mes données"
            onPress={() => {
              haptic.open()
              router.push('/ouvrir')
            }}
          >
            <SettingRow icon={LockKeyhole} color={theme.chart3}>
              <T size={18} style={{ flex: 1 }}>
                Ouvrir mes données
              </T>
              <ChevronRight size={20} color={theme.muted} />
            </SettingRow>
          </Press>
        )}
      </Card>
    </View>
  )
}

/** How operations are filed: the categories, and the rules that choose one. */
function Filing() {
  const theme = useTheme()
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Classement</SectionTitle>
      <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
        <ValueRow
          icon={Tags}
          color={theme.chart2}
          label="Catégories"
          onPress={() => router.push('/categories')}
        />
        <ValueRow
          icon={ListFilter}
          color={theme.chart7}
          label="Règles"
          onPress={() => router.push('/rules')}
        />
      </Card>
    </View>
  )
}

/** The fuel shared with someone (#963), while « Essence » is on. */
function Cars() {
  const theme = useTheme()
  if (!useModules()('fuel')) return null
  return (
    <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
      <Press
        accessibilityLabel="Voitures"
        onPress={() => {
          haptic.open()
          router.push('/settings/cars')
        }}
      >
        <SettingRow icon={Car} color={theme.warning}>
          <T size={18} style={{ flex: 1 }}>
            Voitures
          </T>
          <ChevronRight size={20} color={theme.muted} />
        </SettingRow>
      </Press>
    </Card>
  )
}

/** The theme, how operations are filed, the cars, the locks and the way out; the other settings are still on the web. */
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
      <Filing />
      <Cars />
      <Security />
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
