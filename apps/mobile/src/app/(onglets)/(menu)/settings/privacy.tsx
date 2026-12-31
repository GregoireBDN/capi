import {
  accessCount,
  DATABASE_ACCESS,
  PRIVACY_DETAIL,
} from '@capi/shared/privacy'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { PrivacyCards } from '#/settings/PrivacyCards'
import { databaseAccessesQuery } from '#/settings/queries'
import { SETTING_ICONS } from '#/settings/setting-pages'
import { TesterNotice } from '#/settings/TesterNotice'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { SettingTile } from '#/ui/SettingTile'
import { T } from '#/ui/T'

/** « Accès de Capi » (#743): nothing while the server does not record them. */
function AccessRow() {
  const theme = useTheme()
  const { data } = useQuery(databaseAccessesQuery)
  if (!data?.recorded) return null
  return (
    <Row
      slim
      leading={<SettingTile glyph="clock" color={theme.primary} />}
      title={DATABASE_ACCESS.title}
      amount={
        <T size={16.5} color={theme.muted} numberOfLines={1}>
          {accessCount(data.accesses.length)}
        </T>
      }
      onPress={() => {
        haptic.open()
        router.push('/acces-de-capi')
      }}
    />
  )
}

/**
 * Réglages › Confidentialité (#552, #1855), the web's page: the cards that
 * slide, then the accesses, the testers' switch and the whole policy.
 */
export default function PrivacyPage() {
  const theme = useTheme()
  return (
    <Screen>
      <PageHeader
        title="Confidentialité"
        icon={SETTING_ICONS.privacy}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <PrivacyCards />
      <Card style={{ paddingVertical: 4 }}>
        <AccessRow />
        <TesterNotice />
        <Row
          slim
          leading={<SettingTile glyph="file-text" color={theme.done} />}
          title={PRIVACY_DETAIL}
          onPress={() => openWeb('/confidentialite')}
        />
      </Card>
    </Screen>
  )
}
