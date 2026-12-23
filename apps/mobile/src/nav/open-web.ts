import { Linking } from 'react-native'
import { ORIGIN } from '#/lib/api-client'
import { haptic } from '#/lib/haptics'

/** The same page of the web app, in the phone's browser. */
export function openWeb(address: string) {
  haptic.open()
  void Linking.openURL(`${ORIGIN}${address}`)
}
