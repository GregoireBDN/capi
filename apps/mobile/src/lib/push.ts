import Constants, { ExecutionEnvironment } from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import {
  nativeDevicesControllerRegister,
  nativeDevicesControllerRemove,
  nativeDevicesControllerTest,
} from '#/api'
import type { TestNativePushResultDto } from '#/api/types.gen'
import { keepPushPhone, keptPushPhone } from './device'
import {
  isAppleToken,
  keptPhoneId,
  keptPhoneOf,
  keptPhoneText,
  pushState,
} from './push-state'
import type { Permission, PushState } from './push-state'

/**
 * This phone's notifications (#1352): the installed app asks the iPhone,
 * gives Apple's token to Capi's API (`/api/notifications/native-devices`,
 * #1501) and nothing to anyone else: no Expo push service, no token logged.
 * Expo Go and the browser build cannot receive them (the token Expo Go
 * gets is its own app's), so there this file does nothing.
 */
export const PUSH_HERE =
  Platform.OS === 'ios' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient

/**
 * Which of Apple's two push services gave the token: the stores and
 * TestFlight are `production`, a development build `sandbox`.
 */
const ENVIRONMENT =
  Constants.expoConfig?.extra?.variant === 'development'
    ? 'sandbox'
    : 'production'

const TABLET = Platform.OS === 'ios' && Platform.isPad

// With Capi open, a notification still shows: a banner, no sound.
if (PUSH_HERE)
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
  })

export interface PushHere {
  state: PushState
  /** This phone's id at the API when it is on. */
  id: string | null
}

async function permission(ask: boolean): Promise<Permission> {
  const answer = ask
    ? await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      })
    : await Notifications.getPermissionsAsync()
  if (answer.granted) return 'granted'
  return answer.status === 'denied' ? 'denied' : 'undetermined'
}

/** Where this phone stands for the signed-in user. */
export async function readPush(userId: string): Promise<PushHere> {
  if (!PUSH_HERE) return { state: 'unsupported', id: null }
  const device = keptPhoneOf(keptPushPhone(), userId)
  const state = pushState({
    installed: true,
    permission: await permission(false),
    device,
  })
  return { state, id: state === 'on' ? device : null }
}

/** Gives Apple's token to the API, which answers this phone's id. */
async function register(userId: string): Promise<string> {
  const { data: token } = await Notifications.getDevicePushTokenAsync()
  if (!isAppleToken(token)) throw new Error('no token from Apple')
  const { data } = await nativeDevicesControllerRegister<true>({
    body: {
      token,
      model: TABLET ? 'ipad' : 'iphone',
      environment: ENVIRONMENT,
      deviceName: TABLET ? 'iPad' : 'iPhone',
    },
  })
  keepPushPhone(keptPhoneText(userId, data.id))
  return data.id
}

/**
 * The switch turned on: the iPhone asks its question the first time, from
 * this tap, then the phone is registered. Throws when it could not be.
 */
export async function turnPushOn(userId: string): Promise<PushHere> {
  if (!PUSH_HERE) return { state: 'unsupported', id: null }
  const allowed = await permission(true)
  if (allowed !== 'granted')
    return { state: allowed === 'denied' ? 'denied' : 'off', id: null }
  return { state: 'on', id: await register(userId) }
}

/** The switch turned off, or « Retirer » on this phone. */
export async function turnPushOff(): Promise<void> {
  const id = keptPhoneId(keptPushPhone())
  keepPushPhone(null)
  if (!id) return
  await nativeDevicesControllerRemove<true>({ path: { id } }).catch(
    () => undefined,
  )
}

/** Signing out: this phone is no longer notified for the account. */
export const leavePush = turnPushOff

/**
 * Each time Capi opens signed in with the switch on: Apple may have given
 * a new token, which the API has to know. Silent, tried again next time.
 */
export async function renewPush(userId: string): Promise<void> {
  try {
    if ((await readPush(userId)).state === 'on') await register(userId)
  } catch {
    // No network, or no answer from Apple: next time.
  }
}

/** « Envoyer un essai » to this phone. */
export async function sendTestPush(
  id: string,
): Promise<TestNativePushResultDto['status']> {
  const { data } = await nativeDevicesControllerTest<true>({ path: { id } })
  return data.status
}

/** The address a notification carries, as Capi's API wrote it for Apple. */
export function urlOf(notification: Notifications.Notification): unknown {
  const trigger = notification.request.trigger
  if (trigger && 'type' in trigger && trigger.type === 'push')
    return 'payload' in trigger ? trigger.payload?.url : undefined
  return notification.request.content.data?.url
}
