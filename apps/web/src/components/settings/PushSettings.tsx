import { BellIcon, BellOffIcon, SendIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  readPushState,
  sendTestPush,
  turnPushOff,
  turnPushOn,
} from '#/lib/pwa/push'
import type { PushState } from '#/lib/pwa/push'
import {
  SettingsButtonRow,
  SettingsGroup,
  SettingsInfoRow,
  SettingsSwitchRow,
} from './SettingsList'

const TEST_RESULT = {
  sent: 'Essai envoyé',
  gone: 'Cet appareil ne reçoit plus rien : réactivez les notifications',
  failed: 'L’essai n’est pas parti, réessayez',
  unknown_device: 'Réactivez les notifications sur cet appareil',
} as const

/**
 * This device's notifications (#721): on or off, and « Envoyer un essai »,
 * at the top of Réglages › Notifications (#722).
 */
export function PushSettings({
  onChange,
}: {
  /** Called once this device is turned on or off (the devices list, #722). */
  onChange?: () => void
} = {}) {
  // Read after hydration: the server knows nothing of this device.
  const [push, setPush] = useState<{
    state: PushState
    endpoint: string | null
  }>({ state: 'unsupported', endpoint: null })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void readPushState().then(setPush)
  }, [])

  if (push.state === 'unsupported') return null

  async function toggle(on: boolean) {
    setBusy(true)
    try {
      if (on) {
        const next = await turnPushOn()
        setPush(next)
        if (next.state === 'denied') {
          toast.error('Notifications refusées dans les réglages du téléphone')
        }
      } else {
        await turnPushOff()
        setPush({ state: 'off', endpoint: null })
      }
    } catch {
      toast.error('Impossible d’activer les notifications')
    } finally {
      setBusy(false)
      onChange?.()
    }
  }

  async function test(endpoint: string) {
    setBusy(true)
    try {
      const status = await sendTestPush(endpoint)
      if (status === 'sent') toast.success(TEST_RESULT.sent)
      else toast.error(TEST_RESULT[status])
    } catch {
      toast.error(TEST_RESULT.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsGroup label="Notifications">
      {push.state === 'install-first' && (
        <SettingsInfoRow
          icon={BellIcon}
          tone="primary"
          title="Notifications"
          state="Ajoutez Capi à l’écran d’accueil"
        />
      )}
      {push.state === 'denied' && (
        <SettingsInfoRow
          icon={BellOffIcon}
          tone="muted"
          title="Notifications"
          state="Refusées dans les réglages du téléphone"
        />
      )}
      {(push.state === 'on' || push.state === 'off') && (
        <SettingsSwitchRow
          icon={BellIcon}
          tone="primary"
          title="Notifications sur cet appareil"
          checked={push.state === 'on'}
          onCheckedChange={(checked) => {
            if (!busy) void toggle(checked)
          }}
        />
      )}
      {push.state === 'on' && push.endpoint && (
        <SettingsButtonRow
          icon={SendIcon}
          tone="primary"
          title="Envoyer un essai"
          disabled={busy}
          onClick={() => void test(push.endpoint!)}
        />
      )}
    </SettingsGroup>
  )
}
