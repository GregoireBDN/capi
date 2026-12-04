import { queryOptions } from '@tanstack/react-query'
import {
  notificationsControllerDevices,
  notificationsControllerReadSettings,
  notificationsControllerRemoveDevice,
  notificationsControllerUpdateKind,
  notificationsControllerUpdatePreferences,
} from '#/api'
import type {
  NotificationPreferencesDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

export const notificationKeys = {
  settings: ['notifications', 'settings'] as const,
  devices: ['notifications', 'devices'] as const,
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
