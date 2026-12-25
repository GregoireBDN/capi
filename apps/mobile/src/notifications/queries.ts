import { queryOptions } from '@tanstack/react-query'
import {
  notificationsControllerDevices,
  notificationsControllerReadSettings,
  notificationsControllerRemoveDevice,
  notificationsControllerUpdateKind,
  notificationsControllerUpdatePreferences,
} from '#/api'
import type {
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { dataOf, queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { toast } from '#/ui/Toast'

/** Réglages › Notifications (#722): every notification, quiet hours, digest. */
export const notificationSettingsQuery = queryOptions({
  queryKey: ['notifications', 'settings'],
  queryFn: () => dataOf(notificationsControllerReadSettings<true>()),
})

/** The devices that receive the notifications. */
export const notificationDevicesQuery = queryOptions({
  queryKey: ['notifications', 'devices'],
  queryFn: () => dataOf(notificationsControllerDevices<true>()),
  staleTime: 0,
})

const KEY = notificationSettingsQuery.queryKey

/** Shown at once, then saved; a refusal says so and reads the truth again. */
async function save(
  shown: (current: NotificationSettingsDto) => NotificationSettingsDto,
  send: () => Promise<unknown>,
) {
  queryClient.setQueryData<NotificationSettingsDto>(
    KEY,
    (current) => current && shown(current),
  )
  try {
    await send()
  } catch (error) {
    haptic.refused()
    toast({ text: saveFailure(error) })
    await queryClient.invalidateQueries({ queryKey: KEY })
  }
}

/** One notification's change: every change is saved at once. */
export const changeKind = (
  setting: NotificationKindSettingDto,
  next: Partial<UpdateNotificationKindDto>,
) => {
  const body: UpdateNotificationKindDto = {
    kind: setting.kind,
    enabled: setting.enabled,
    channel: setting.channel,
    ...next,
  }
  return save(
    (current) => ({
      ...current,
      kinds: current.kinds.map((each) =>
        each.kind === body.kind ? { ...each, ...body } : each,
      ),
    }),
    () => notificationsControllerUpdateKind<true>({ body }),
  )
}

/** « Ne pas déranger » and « Résumé du jour ». */
export const changePreferences = (
  current: NotificationSettingsDto,
  next: Partial<NotificationPreferencesDto>,
) => {
  const body: NotificationPreferencesDto = {
    quietHoursEnabled: current.quietHoursEnabled,
    quietStartMinute: current.quietStartMinute,
    quietEndMinute: current.quietEndMinute,
    digestEnabled: current.digestEnabled,
    digestMinute: current.digestMinute,
    ...next,
  }
  return save(
    (shown) => ({ ...shown, ...body }),
    () => notificationsControllerUpdatePreferences<true>({ body }),
  )
}

/** A device stops receiving the notifications. */
export async function removeDevice(id: string) {
  await notificationsControllerRemoveDevice<true>({ path: { id } })
  await queryClient.invalidateQueries({
    queryKey: notificationDevicesQuery.queryKey,
  })
}
