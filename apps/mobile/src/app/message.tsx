import { Redirect, router } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  givenMessage,
  markMessage,
  MESSAGE_PAGES,
} from '#/announcements/message'
import { MessageScreen } from '#/announcements/MessageScreen'
import { haptic } from '#/lib/haptics'

/**
 * The admin's message (#1850), full screen, opened by `useMessage` over the
 * tabs. The code and a page take its place: « ‹ » from there goes back to
 * Capi, never to the message.
 */
export default function Message() {
  const [message] = useState(givenMessage)
  useEffect(() => {
    if (message) markMessage(message, false)
  }, [message])
  if (!message) return <Redirect href="/" />

  const act = () => {
    haptic.open()
    if (message.kind === 'code') return router.replace('/cle-de-secours')
    // The code is done once it is made, not once tapped.
    markMessage(message, true)
    if (message.kind === 'capture') {
      router.dismissTo('/settings/capture')
      router.push('/raccourci?pour=apple_pay')
    } else if (message.page) router.dismissTo(MESSAGE_PAGES[message.page])
    else router.back()
  }
  const close = () => {
    haptic.key()
    router.back()
  }
  const toRead = message.kind === 'text' && !message.page
  return (
    <MessageScreen
      message={message}
      onAct={act}
      onClose={toRead ? act : close}
    />
  )
}
