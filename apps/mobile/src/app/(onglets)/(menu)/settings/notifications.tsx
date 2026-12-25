import {
  FAMILY_WORDS,
  hourLabel,
  isKindShown,
  kindLine,
  kindWords,
} from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Bell,
  Laptop,
  ListChecks,
  Moon,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { PushDeviceDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { KIND_ICONS, TONES } from '#/notifications/icons'
import { KindRow } from '#/notifications/KindRow'
import {
  changeKind,
  changePreferences,
  notificationDevicesQuery,
  notificationSettingsQuery,
  removeDevice,
} from '#/notifications/queries'
import { SettingsSection } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const CARD = { paddingHorizontal: 14, paddingVertical: 2 } as const

function deviceIcon(name: string): LucideIcon {
  if (name === 'iPhone' || name === 'Android') return Smartphone
  if (name === 'iPad') return Tablet
  return Laptop
}

/**
 * The devices that receive the notifications, ✕ to take one off. This
 * phone joins them with the installed app (#1349): Expo Go cannot receive
 * Capi's notifications.
 */
function Devices() {
  const theme = useTheme()
  const devices = useQuery(notificationDevicesQuery).data ?? []
  const remove = (device: PushDeviceDto) =>
    ask({
      title: `Retirer ${device.deviceName} ?`,
      about: 'Il ne recevra plus les notifications.',
      action: 'Retirer',
      cancel: 'Annuler',
      run: async () => {
        try {
          await removeDevice(device.id)
          haptic.done()
          toast({ text: `${device.deviceName} retiré` })
        } catch (error) {
          haptic.refused()
          toast({ text: saveFailure(error) })
        }
      },
    })
  return (
    <SettingsSection title="Appareils">
      <Card style={{ paddingVertical: 4 }}>
        <Row
          leading={<Disc icon={Smartphone} color={theme.primary} />}
          title="Cet iPhone"
          amount={
            <T size={16.5} color={theme.muted} numberOfLines={1}>
              Avec l’app installée
            </T>
          }
        />
        {devices.map((device) => (
          <Row
            key={device.id}
            leading={
              <Disc icon={deviceIcon(device.deviceName)} color={theme.chart6} />
            }
            title={device.deviceName}
            trailing={
              <RoundKey
                kind="band"
                icon={X}
                label={`Retirer ${device.deviceName}`}
                onPress={() => remove(device)}
              />
            }
          />
        ))}
      </Card>
    </SettingsSection>
  )
}

/**
 * Réglages › Notifications (#722, « Liste + feuille »): the devices, « Ne
 * pas déranger » and « Résumé du jour », then every notification by family,
 * a switch each; a tap on the name opens its half panel. Security stays on.
 * Every change is saved at once.
 */
export default function NotificationsPage() {
  const theme = useTheme()
  const isOn = useModules()
  const settings = useQuery(notificationSettingsQuery)
  const data = settings.data
  const families = (Object.keys(FAMILY_WORDS) as NotificationFamily[])
    .map((family) => ({
      family,
      kinds: (data?.kinds ?? []).filter(
        (each) =>
          each.family === family &&
          kindWords(each.kind) !== undefined &&
          Object.hasOwn(KIND_ICONS, each.kind) &&
          // Never a kind of a switched-off module (#982).
          isKindShown(each.kind, isOn),
      ),
    }))
    .filter(({ kinds }) => kinds.length > 0)
  return (
    <Screen>
      <PageHeader
        title="Notifications"
        icon={Bell}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <Devices />
      {data ? (
        <>
          <SettingsSection title="Ne pas déranger et résumé">
            <Card style={CARD}>
              <KindRow
                icon={Moon}
                color={theme.chart1}
                title="Ne pas déranger"
                line={`${hourLabel(data.quietStartMinute)} – ${hourLabel(data.quietEndMinute)}`}
                on={data.quietHoursEnabled}
                onSwitch={(quietHoursEnabled) =>
                  void changePreferences(data, { quietHoursEnabled })
                }
                onOpen={() => router.push('/horaires?on=quiet')}
              />
              <KindRow
                icon={ListChecks}
                color={theme.primary}
                title="Résumé du jour"
                line={hourLabel(data.digestMinute)}
                on={data.digestEnabled}
                onSwitch={(digestEnabled) =>
                  void changePreferences(data, { digestEnabled })
                }
                onOpen={() => router.push('/horaires?on=digest')}
              />
            </Card>
          </SettingsSection>
          {families.map(({ family, kinds }) => (
            <SettingsSection key={family} title={FAMILY_WORDS[family].label}>
              <Card style={CARD}>
                {kinds.map((setting) => {
                  const words = kindWords(setting.kind)
                  if (!words) return null
                  return (
                    <KindRow
                      key={setting.kind}
                      icon={KIND_ICONS[setting.kind]}
                      color={theme[TONES[FAMILY_WORDS[family].tone]]}
                      title={words.title}
                      line={kindLine(setting, words)}
                      on={setting.enabled}
                      locked={setting.locked}
                      onSwitch={(enabled) =>
                        void changeKind(setting, { enabled })
                      }
                      onOpen={() =>
                        router.push(`/notification?kind=${setting.kind}`)
                      }
                    />
                  )
                })}
              </Card>
            </SettingsSection>
          ))}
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
