import {
  ALWAYS_ON,
  DELIVERY,
  deliveryWords,
  onCount,
  SUBJECTS,
} from '@capi/shared/notification-subjects'
import type { DeliveryRow } from '@capi/shared/notification-subjects'
import { FAMILY_WORDS } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Href } from 'expo-router'
import type { NotificationSettingsDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { notificationSettingsQuery } from '#/notifications/queries'
import { ThisPhone } from '#/notifications/ThisPhone'
import { useDevices } from '#/notifications/use-devices'
import { useSubjects } from '#/notifications/use-subjects'
import { SETTING_ICONS } from '#/settings/setting-pages'
import { SettingsSection } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SettingTile } from '#/ui/SettingTile'
import { SwitchDetailRow } from '#/ui/SwitchDetailRow'
import { T } from '#/ui/T'

const PANELS: Record<DeliveryRow, Href> = {
  quiet: '/horaires?on=quiet',
  digest: '/horaires?on=digest',
  channel: '/recevoir',
  devices: '/appareils-prevenus',
}

/** « Me prévenir pour »: a switch a subject, its name opens what is in it. */
function Subjects({ settings }: { settings: NotificationSettingsDto }) {
  const theme = useTheme()
  const { kindsOf, isSubjectOn, switchSubject } = useSubjects(settings)
  return (
    <SettingsSection title="Me prévenir pour">
      <Card style={{ paddingVertical: 4 }}>
        {(Object.keys(SUBJECTS) as NotificationFamily[]).map((family) => {
          if (kindsOf(family).length === 0) return null
          const { glyph } = SUBJECTS[family]
          const { label } = FAMILY_WORDS[family]
          const tile = <SettingTile glyph={glyph} color={theme.primary} />
          const openIt = () => router.push(`/settings/notifications/${family}`)
          if (family === 'security')
            return (
              <SetRow
                key={family}
                tile={tile}
                title={label}
                value={ALWAYS_ON}
                onOpen={openIt}
              />
            )
          return (
            <SwitchDetailRow
              key={family}
              leading={tile}
              title={label}
              open={onCount(kindsOf(family))}
              on={isSubjectOn(family)}
              onSwitch={(enabled) => void switchSubject(family, enabled)}
              onOpen={openIt}
            />
          )
        })}
      </Card>
    </SettingsSection>
  )
}

/** « Quand et où »: each row says what is set and opens its half panel. */
function Delivery({ settings }: { settings: NotificationSettingsDto }) {
  const theme = useTheme()
  const words = deliveryWords(settings, useDevices()?.length)
  return (
    <SettingsSection title="Quand et où">
      <Card style={{ paddingVertical: 4 }}>
        {(Object.keys(DELIVERY) as DeliveryRow[]).map((row) => (
          <SetRow
            key={row}
            tile={
              <SettingTile glyph={DELIVERY[row].glyph} color={theme.chart7} />
            }
            title={DELIVERY[row].label}
            value={words[row]}
            onOpen={() => router.push(PANELS[row])}
          />
        ))}
      </Card>
    </SettingsSection>
  )
}

function SetRow({
  tile,
  title,
  value,
  onOpen,
}: {
  tile: React.ReactNode
  title: string
  value: string
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <Row
      slim
      leading={tile}
      title={title}
      amount={
        <T size={16.5} color={theme.muted} numberOfLines={1}>
          {value}
        </T>
      }
      onPress={() => {
        haptic.open()
        onOpen()
      }}
    />
  )
}

/**
 * Réglages › Notifications (#722; the owner's « Cinq interrupteurs »,
 * #1645), the web page's own: this phone and its test (#1352), one switch a
 * subject whose name opens what is in it, then when and where they come.
 * Security stays on. Every change is saved at once.
 */
export default function NotificationsPage() {
  const settings = useQuery(notificationSettingsQuery)
  const data = settings.data
  return (
    <Screen>
      <PageHeader
        title="Notifications"
        icon={SETTING_ICONS.notifications}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <ThisPhone />
      {data ? (
        <>
          <Subjects settings={data} />
          <Delivery settings={data} />
        </>
      ) : (
        settings.isError && (
          <LoadError
            error={settings.error}
            busy={settings.isFetching}
            onRetry={() => void settings.refetch()}
          />
        )
      )}
    </Screen>
  )
}
