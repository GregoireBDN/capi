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
import { Skeleton } from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { NotificationSettingsDto } from '#/api/types.gen'
import {
  PushSettings,
  SettingsButtonRow,
  SettingsGroup,
  SettingsLinkRow,
} from '#/components/settings'
import { useModules } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'
import { ChannelSheet } from './ChannelSheet'
import { DevicesSheet, useDeviceCount } from './DevicesSheet'
import { PreferenceSheet } from './PreferenceSheet'
import { notificationKeys, notificationSettingsQuery } from './queries'
import { subjectKinds } from './subject-kinds'
import { useNotificationChanges } from './use-notification-changes'

/**
 * Réglages › Notifications (#722; the owner's « Cinq interrupteurs »,
 * #1645): this device, a line a subject that says how many are on and opens
 * its page, where its switch is, then when and where they come. Security
 * stays on. Every change is saved at once.
 */
export function NotificationsPage() {
  const queryClient = useQueryClient()
  const { data } = useQuery(notificationSettingsQuery)
  return (
    <div className="space-y-4">
      <PushSettings
        onChange={() =>
          void queryClient.invalidateQueries({
            queryKey: notificationKeys.devices,
          })
        }
      />
      {data ? (
        <>
          <Subjects settings={data} />
          <Delivery settings={data} />
        </>
      ) : (
        <Skeleton className="rounded-card h-28" />
      )}
    </div>
  )
}

function Subjects({ settings }: { settings: NotificationSettingsDto }) {
  const isOn = useModules()
  return (
    <SettingsGroup title="Me prévenir pour">
      {(Object.keys(SUBJECTS) as NotificationFamily[]).map((family) => {
        const kinds = subjectKinds(settings, family, isOn)
        if (kinds.length === 0) return null
        const { glyph } = SUBJECTS[family]
        const { label } = FAMILY_WORDS[family]
        return (
          <SettingsLinkRow
            key={family}
            to={ROUTES.settingsNotificationsSubject}
            params={{ subject: family }}
            glyph={glyph}
            tone="blue"
            title={label}
            value={{
              words: family === 'security' ? ALWAYS_ON : onCount(kinds),
            }}
          />
        )
      })}
    </SettingsGroup>
  )
}

/** « Quand et où »: each row says what is set and opens its sheet. */
function Delivery({ settings }: { settings: NotificationSettingsDto }) {
  const [open, setOpen] = useState<DeliveryRow | null>(null)
  const { changePreferences, setChannel } = useNotificationChanges()
  const words = deliveryWords(settings, useDeviceCount())
  const close = () => setOpen(null)
  return (
    <>
      <SettingsGroup title="Quand et où">
        {(Object.keys(DELIVERY) as DeliveryRow[]).map((row) => (
          <SettingsButtonRow
            key={row}
            tile={{ glyph: DELIVERY[row].glyph, tone: 'violet' }}
            title={DELIVERY[row].label}
            value={{ words: words[row] }}
            opens
            onClick={() => setOpen(row)}
          />
        ))}
      </SettingsGroup>
      <PreferenceSheet
        kind={open === 'quiet' || open === 'digest' ? open : null}
        preferences={settings}
        onChange={(next) => changePreferences(settings, next)}
        onClose={close}
      />
      <ChannelSheet
        open={open === 'channel'}
        kinds={settings.kinds}
        onChange={(channel) => setChannel({ channel })}
        onClose={close}
      />
      <DevicesSheet open={open === 'devices'} onClose={close} />
    </>
  )
}
