import { DELIVERY } from '@capi/shared/notification-subjects'
import { Laptop, Smartphone, Tablet, X } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { PanelPage } from '#/budget/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { useDevices } from '#/notifications/use-devices'
import type { Device } from '#/notifications/use-devices'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

function deviceIcon(name: string): LucideIcon {
  if (name === 'iPhone' || name === 'Android') return Smartphone
  if (name === 'iPad') return Tablet
  return Laptop
}

const askRemove = (device: Device) =>
  ask({
    title: `Retirer ${device.name} ?`,
    about: 'Il ne recevra plus les notifications.',
    action: 'Retirer',
    cancel: 'Annuler',
    run: async () => {
      try {
        await device.remove()
        haptic.done()
        toast({ text: `Appareil retiré · ${device.name}` })
      } catch (error) {
        haptic.refused()
        toastFailed(saveFailure(error))
      }
    },
  })

/**
 * Réglages › Notifications › « Appareils », a half panel (#1645): the
 * browsers and phones that receive the notifications, ✕ to take one off.
 */
export default function NotifiedDevicesPanel() {
  const theme = useTheme()
  const devices = useDevices()
  return (
    <Sheet>
      <PanelPage title={DELIVERY.devices.label} foot={40}>
        {devices?.length === 0 && (
          <T color={theme.muted}>Aucun appareil ne reçoit les notifications.</T>
        )}
        {devices && devices.length > 0 && (
          <Card style={{ paddingVertical: 4 }}>
            {devices.map((device) => (
              <Row
                key={device.key}
                leading={
                  <Disc icon={deviceIcon(device.name)} color={theme.chart7} />
                }
                title={device.name}
                subtitle={device.line}
                trailing={
                  <RoundKey
                    kind="band"
                    icon={X}
                    label={`Retirer ${device.name}`}
                    onPress={() => askRemove(device)}
                  />
                }
              />
            ))}
          </Card>
        )}
      </PanelPage>
    </Sheet>
  )
}
