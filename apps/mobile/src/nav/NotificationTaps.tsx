import { router, useRootNavigationState } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { useEffect, useRef } from 'react'
import { PUSH_HERE, renewPush, urlOf } from '#/lib/push'
import { tapPages } from '#/lib/push-state'

/**
 * A tap on a notification opens its page (#1352), Capi open or closed, and
 * only for a signed-in user: this is drawn under the guards. The same place
 * tells the API the phone's token again each time Capi opens.
 */
export function NotificationTaps({ userId }: { userId: string }) {
  if (!PUSH_HERE) return null
  return <Taps userId={userId} />
}

function Taps({ userId }: { userId: string }) {
  const ready = Boolean(useRootNavigationState().key)
  const tap = Notifications.useLastNotificationResponse()
  const opened = useRef<string | null>(null)

  useEffect(() => {
    void renewPush(userId)
  }, [userId])

  useEffect(() => {
    if (!ready || !tap) return
    if (tap.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return
    const id = tap.notification.request.identifier
    if (opened.current === id) return
    opened.current = id
    for (const page of tapPages(urlOf(tap.notification)))
      router.push(page)
    // Opened once: coming back to Capi later does not open it again.
    void Notifications.clearLastNotificationResponseAsync()
  }, [ready, tap])

  return null
}
