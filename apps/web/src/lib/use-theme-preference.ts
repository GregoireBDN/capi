import { useCallback } from 'react'
import { toast } from '#/lib/toast'
import { profileControllerUpdate } from '#/api'
import { useAuth } from '#/lib/auth-context'
import { iris } from '#/lib/iris'
import type { Place } from '#/lib/iris'
import { lookOf, useTheme } from '#/lib/use-theme'
import type { ThemeMode } from '#/lib/use-theme'

/**
 * The user's theme: applied immediately on this device, then saved on the
 * account so it follows them to their other devices. The new colours open as
 * a circle (`iris`) from `from`, else from where the finger was.
 */
export function useThemePreference() {
  const { mode, setThemeMode } = useTheme()
  const { refresh } = useAuth()

  const setPreference = useCallback(
    async (value: ThemeMode, from?: Place) => {
      if (lookOf(value) === lookOf(mode)) setThemeMode(value)
      else iris(() => setThemeMode(value), 'theme', from)
      const res = await profileControllerUpdate({
        body: { theme: value },
        throwOnError: false,
      })
      if (res.error) {
        toast.error('Thème gardé, sur cet appareil seulement')
        return
      }
      await refresh()
    },
    [mode, setThemeMode, refresh],
  )

  return { mode, setPreference }
}
