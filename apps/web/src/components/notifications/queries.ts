import { queryOptions } from '@tanstack/react-query'
import {
  nativeDevicesControllerDevices,
  nativeDevicesControllerRemove,
  notificationsControllerDevices,
  notificationsControllerReadSettings,
  notificationsControllerRemoveDevice,
  notificationsControllerSetChannel,
  notificationsControllerSwitchFamily,
  notificationsControllerUpdateKind,
  notificationsControllerUpdatePreferences,
} from '#/api'
import type {
  NotificationChannelDto,
  NotificationPreferencesDto,
  SwitchNotificationFamilyDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

export const notificationKeys = {
  settings: ['notifications', 'settings'] as const,
  devices: ['notifications', 'devices'] as const,
  phones: ['notifications', 'native-devices'] as const,
}

/** Réglages › Notifications (#722): every notification, quiet hours, digest. */
export const notificationSettingsQuery = queryOptions({
  queryKey: notificationKeys.settings,
  queryFn: () =>
    unwrap(notificationsControllerReadSettings({ throwOnError: false })),
})

/** The devices that receive the notifications. */
export const notificationDevicesQuery = queryOptions({
  queryKey: notificationKeys.devices,
  queryFn: () =>
    unwrap(notificationsControllerDevices({ throwOnError: false })),
  staleTime: 0,
})

export const updateKind = (body: UpdateNotificationKindDto) =>
  unwrap(notificationsControllerUpdateKind({ body, throwOnError: false }))

export const updatePreferences = (body: NotificationPreferencesDto) =>
  unwrap(
    notificationsControllerUpdatePreferences({ body, throwOnError: false }),
  )

export const removeDevice = (id: string) =>
  unwrap(
    notificationsControllerRemoveDevice({ path: { id }, throwOnError: false }),
  )

/** The phones the installed app notifies (#1501). */
export const nativeDevicesQuery = queryOptions({
  queryKey: notificationKeys.phones,
  queryFn: () =>
    unwrap(nativeDevicesControllerDevices({ throwOnError: false })),
  staleTime: 0,
})

export const removeNativeDevice = (id: string) =>
  unwrap(nativeDevicesControllerRemove({ path: { id }, throwOnError: false }))

/** A whole subject on or off, its choices kept for next time (#1645). */
export const switchFamily = (body: SwitchNotificationFamilyDto) =>
  unwrap(notificationsControllerSwitchFamily({ body, throwOnError: false }))

/** « Recevoir par »: one way for all but the security ones (#1645). */
export const setChannel = (body: NotificationChannelDto) =>
  unwrap(notificationsControllerSetChannel({ body, throwOnError: false }))
