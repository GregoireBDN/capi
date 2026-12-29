import { useQuery } from '@tanstack/react-query'
import { useMe } from '#/lib/queries'
import {
  nativeDevicesQuery,
  notificationDevicesQuery,
  pushHereQuery,
  removeDevice,
  removeNativeDevice,
} from './queries'

export interface Device {
  key: string
  name: string
  /** A few words under the name: which of the two it is. */
  line?: string
  remove: () => Promise<void>
}

/**
 * The devices that receive the notifications: the browsers (the website's
 * Web Push) and the phones of the installed app (#1352), this one named.
 * `undefined` until both are read.
 */
export function useDevices(): Device[] | undefined {
  const userId = useMe().data?.id
  const here = useQuery(pushHereQuery(userId)).data?.id ?? null
  const browsers = useQuery(notificationDevicesQuery).data
  const phones = useQuery(nativeDevicesQuery).data
  if (!browsers || !phones) return undefined
  return [
    ...phones.map((phone) => ({
      key: phone.id,
      name: phone.deviceName,
      line: phone.id === here ? 'Cet iPhone' : 'App Capi',
      remove: () => removeNativeDevice(phone.id, phone.id === here),
    })),
    ...browsers.map((browser) => ({
      key: browser.id,
      name: browser.deviceName,
      remove: () => removeDevice(browser.id),
    })),
  ]
}
