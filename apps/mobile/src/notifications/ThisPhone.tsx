import { TEST_PUSH_WORDS } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking } from 'react-native'
import { haptic } from '#/lib/haptics'
import type { PushHere } from '#/lib/push'
import { useMe } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { SettingTile } from '#/ui/SettingTile'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { Toggle } from '#/ui/Toggle'
import { pushHereQuery, switchPushHere, testPushHere } from './queries'

const CARD = { paddingVertical: 4 } as const

/**
 * This phone's notifications, as it stands: the switch and « Envoyer un
 * essai » in the installed app, the way to the iPhone's settings once they
 * refuse Capi, and a word where the app cannot receive any (Expo Go).
 */
export function ThisPhoneCard({
  push,
  busy,
  onSwitch,
  onTest,
}: {
  push: PushHere
  busy: boolean
  onSwitch: (on: boolean) => void
  onTest: (id: string) => void
}) {
  const theme = useTheme()
  if (push.state === 'unsupported')
    return (
      <Card style={CARD}>
        <Row
          slim
          leading={<SettingTile glyph="bell" color={theme.primary} />}
          title="Notifications"
          amount={
            <T size={16.5} color={theme.muted} numberOfLines={1}>
              Avec l’app installée
            </T>
          }
        />
      </Card>
    )
  if (push.state === 'denied')
    return (
      <Card style={CARD}>
        <Row
          slim
          leading={<SettingTile glyph="bell-slash" color={theme.destructive} />}
          title="Notifications refusées"
          subtitle="Ouvrir les réglages de l’iPhone"
          onPress={() => {
            haptic.open()
            void Linking.openSettings()
          }}
        />
      </Card>
    )
  const id = push.id
  return (
    <Card style={CARD}>
      <Row
        slim
        leading={<SettingTile glyph="bell" color={theme.primary} />}
        title="Notifications"
        trailing={
          <Toggle
            label="Notifications"
            value={push.state === 'on'}
            disabled={busy}
            onChange={onSwitch}
          />
        }
      />
      {id && (
        <Row
          slim
          leading={
            <SettingTile glyph="paper-plane-tilt" color={theme.primary} />
          }
          title="Envoyer un essai"
          onPress={() => {
            if (!busy) onTest(id)
          }}
        />
      )}
    </Card>
  )
}

/** Réglages › Notifications › this phone (#1352), saved at each tap. */
export function ThisPhone() {
  const userId = useMe().data?.id
  const push = useQuery(pushHereQuery(userId)).data
  const [busy, setBusy] = useState(false)
  if (!userId || !push) return null

  async function during(run: () => Promise<void>) {
    setBusy(true)
    try {
      await run()
    } catch (error) {
      haptic.refused()
      toastFailed(saveFailure(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ThisPhoneCard
      push={push}
      busy={busy}
      onSwitch={(on) =>
        void during(async () => {
          const next = await switchPushHere(userId, on)
          if (next.state === 'on') haptic.done()
          if (next.state === 'denied') haptic.refused()
        })
      }
      onTest={(id) =>
        void during(async () => {
          const status = await testPushHere(userId, id)
          const words = TEST_PUSH_WORDS[status]
          if (status === 'sent') {
            haptic.done()
            toast({ text: words })
          } else {
            haptic.refused()
            toastFailed(words)
          }
        })
      }
    />
  )
}
