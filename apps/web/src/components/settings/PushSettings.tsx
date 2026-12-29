import { BellIcon, BellOffIcon, SendIcon } from 'lucide-react'
import { TEST_PUSH_WORDS } from '@capi/shared/notifications'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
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

const TEST_RESULT = TEST_PUSH_WORDS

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
          toast.error('Notifications bloquées : autorisez Capi dans Réglages')
        }
      } else {
        await turnPushOff()
        setPush({ state: 'off', endpoint: null })
      }
    } catch {
      toast.error('Notifications pas activées, réessayez')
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
