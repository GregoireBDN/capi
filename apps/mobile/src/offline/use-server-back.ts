import { useIsFocused } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { authControllerMe } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { dataOf, enter } from '#/lib/queries'
import { isSignedOut } from '#/lib/session-fetch'

const EVERY_MS = 10_000

/**
 * Asks the server every 10 s, and on each return to the front, whether it
 * answers again (#1353). Capi then opens by itself, but never over an open
 * panel: it waits for the panel to close.
 */
export function useServerBack() {
  const focused = useIsFocused()
  /** Who the server says is signed in; null once it says nobody is. */
  const [found, setFound] = useState<UserDto | null>()
  const [asking, setAsking] = useState(false)

  const ask = useCallback(async () => {
    setAsking(true)
    try {
      setFound(await dataOf(authControllerMe<true>()))
    } catch (error) {
      if (isSignedOut(error)) setFound(null)
    } finally {
      setAsking(false)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => void ask(), EVERY_MS)
    const state = AppState.addEventListener('change', (now) => {
      if (now === 'active') void ask()
    })
    return () => {
      clearInterval(timer)
      state.remove()
    }
  }, [ask])

  useEffect(() => {
    if (found !== undefined && focused) enter(found)
  }, [found, focused])

  return { ask, asking }
}
