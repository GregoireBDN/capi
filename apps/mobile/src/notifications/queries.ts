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
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  NotificationChannelDto,
  SwitchNotificationFamilyDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { readPush, sendTestPush, turnPushOff, turnPushOn } from '#/lib/push'
import type { PushHere } from '#/lib/push'
import { dataOf, queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { toastFailed } from '#/ui/Toast'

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
    toastFailed(saveFailure(error))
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

/** A whole subject (#1645): the server says which ones come back with it. */
export async function switchFamily(body: SwitchNotificationFamilyDto) {
  try {
    const settings = await dataOf(
      notificationsControllerSwitchFamily<true>({ body }),
    )
    queryClient.setQueryData<NotificationSettingsDto>(KEY, settings)
  } catch (error) {
    haptic.refused()
    toastFailed(saveFailure(error))
    await queryClient.invalidateQueries({ queryKey: KEY })
  }
}

/** « Recevoir par »: every notification at once, security keeps its own. */
export const setChannel = (body: NotificationChannelDto) =>
  save(
    (current) => ({
      ...current,
      kinds: current.kinds.map((each) =>
        each.locked ? each : { ...each, ...body },
      ),
    }),
    () => notificationsControllerSetChannel<true>({ body }),
  )

/** The phones the installed app notifies (#1501). */
export const nativeDevicesQuery = queryOptions({
  queryKey: ['notifications', 'native-devices'],
  queryFn: () => dataOf(nativeDevicesControllerDevices<true>()),
  staleTime: 0,
})

/** Where this phone stands (#1352); read again when the page comes back. */
export const pushHereQuery = (userId: string | undefined) =>
  queryOptions({
    queryKey: ['notifications', 'here', userId],
    queryFn: (): Promise<PushHere> =>
      userId ? readPush(userId) : Promise.resolve(NOT_HERE),
    staleTime: 0,
    gcTime: 0,
  })

const NOT_HERE: PushHere = { state: 'unsupported', id: null }

const readDevicesAgain = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['notifications', 'here'] }),
    queryClient.invalidateQueries({ queryKey: nativeDevicesQuery.queryKey }),
    queryClient.invalidateQueries({
      queryKey: notificationDevicesQuery.queryKey,
    }),
  ])

/** This phone's switch: the iPhone asks its question the first time. */
export async function switchPushHere(
  userId: string,
  on: boolean,
): Promise<PushHere> {
  try {
    if (on) return await turnPushOn(userId)
    await turnPushOff()
    return { state: 'off', id: null }
  } finally {
    await readDevicesAgain()
  }
}

/** « Envoyer un essai »; a phone Apple no longer knows is switched off. */
export async function testPushHere(userId: string, id: string) {
  const status = await sendTestPush(id)
  if (status === 'gone') await switchPushHere(userId, false)
  return status
}

/** A device stops receiving the notifications. */
export async function removeDevice(id: string) {
  await notificationsControllerRemoveDevice<true>({ path: { id } })
  await readDevicesAgain()
}

/** A phone the installed app notifies stops; this one switches off. */
export async function removeNativeDevice(id: string, here: boolean) {
  if (here) await turnPushOff()
  else await nativeDevicesControllerRemove<true>({ path: { id } })
  await readDevicesAgain()
}
