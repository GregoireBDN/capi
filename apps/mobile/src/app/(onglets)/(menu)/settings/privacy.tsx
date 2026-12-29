import { SETTING_ICONS } from '#/settings/setting-pages'
import {
  accessTime,
  DATABASE_ACCESS_LABELS,
  PRIVACY_WORDS,
} from '@capi/shared/privacy'
import type { PrivacyWords } from '@capi/shared/privacy'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Bot,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  MapPin,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { databaseAccessesQuery } from '#/settings/queries'
import { SettingsSection } from '#/settings/SettingsRows'
import { TesterNotice } from '#/settings/TesterNotice'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

/** Each fact's icon and colour; its words are the web app's. */
const LOOKS: Record<PrivacyWords['key'], [LucideIcon, Tone]> = {
  what: [Database, 'primary'],
  where: [MapPin, 'chart1'],
  who: [Eye, 'warning'],
  tracking: [ShieldCheck, 'chart3'],
  claude: [Bot, 'muted'],
  'how-long': [Clock, 'destructive'],
}
const ACCESS_LOOKS = {
  direct: [Terminal, 'warning'],
  dump: [Copy, 'destructive'],
} as const satisfies Record<string, [LucideIcon, Tone]>

/** A question's answer: its disc, its title, then the whole answer. */
function Fact({
  icon,
  color,
  title,
  children,
}: {
  icon: LucideIcon
  color: string
  title: string
  children: string
}) {
  const theme = useTheme()
  return (
    <View accessible style={{ flexDirection: 'row', gap: 14 }}>
      <Disc icon={icon} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <T weight={500}>{title}</T>
        <T size={16} color={theme.muted}>
          {children}
        </T>
      </View>
    </View>
  )
}

/**
 * « Transparence » (#743): every time the person who runs the server opened
 * the database outside the app, when and how, never what. Nothing while the
 * server does not record them.
 */
function Transparency() {
  const theme = useTheme()
  const { data } = useQuery(databaseAccessesQuery)
  if (!data?.recorded) return null
  return (
    <SettingsSection title="Transparence">
      <Card style={{ padding: 16, gap: 16 }}>
        {data.accesses.length === 0 ? (
          <Fact
            icon={ShieldCheck}
            color={theme.chart3}
            title="Aucun accès direct"
          >
            Chaque ouverture de la base hors de l’app s’affiche ici.
          </Fact>
        ) : (
          data.accesses.map(({ at, kind }) => (
            <Fact
              key={`${at}-${kind}`}
              icon={ACCESS_LOOKS[kind][0]}
              color={theme[ACCESS_LOOKS[kind][1]]}
              title={DATABASE_ACCESS_LABELS[kind]}
            >
              {accessTime(at)}
            </Fact>
          ))
        )}
      </Card>
    </SettingsSection>
  )
}

/**
 * Réglages › Confidentialité (#552): the testers' notice, « B · Une ligne
 * par question »: what, where, who, trackers, Claude, how long, each answer
 * in full; then the database accesses (#743) and how to leave.
 */
export default function PrivacyPage() {
  const theme = useTheme()
  // No line about Claude while « Assistant IA » is off (#1053).
  const assistant = useModules()('assistant')
  const go = (to: '/settings/data' | '/settings/danger') => {
    haptic.open()
    router.push(to)
  }
  return (
    <Screen>
      <PageHeader
        title="Confidentialité"
        icon={SETTING_ICONS.privacy}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <Card accessibilityLabel="Vos données" style={{ padding: 16, gap: 18 }}>
        {PRIVACY_WORDS.filter(({ key }) => assistant || key !== 'claude').map(
          ({ key, title, detail }) => (
            <Fact
              key={key}
              icon={LOOKS[key][0]}
              color={theme[LOOKS[key][1]]}
              title={title}
            >
              {detail}
            </Fact>
          ),
        )}
      </Card>
      <TesterNotice />
      <Transparency />
      <View style={{ gap: 8 }}>
        <Button
          kind="quiet"
          icon={Download}
          label="Télécharger mes données"
          onPress={() => go('/settings/data')}
        />
        <Button
          kind="danger"
          icon={Trash2}
          label="Supprimer mon compte"
          onPress={() => go('/settings/danger')}
        />
        <View style={{ alignItems: 'center' }}>
          <TextLink
            label="Politique de confidentialité"
            onPress={() => openWeb('/confidentialite')}
          />
        </View>
      </View>
    </Screen>
  )
}
