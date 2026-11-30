import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

interface LaunchParams {
  targetURL?: string
}

/**
 * The installed app's `launch_handler` is `focus-existing` (#539): a link or a
 * hand-over from a tab focuses the open Capi window instead of opening a
 * second one, and this moves it to the page asked for, client-side (a page
 * being edited keeps its own guard). Chromium on a computer only.
 */
export function useLaunchQueue() {
  const router = useRouter()
  useEffect(() => {
    const queue = (
      window as Window & {
        launchQueue?: {
          setConsumer: (consumer: (params: LaunchParams) => void) => void
        }
      }
    ).launchQueue
    queue?.setConsumer(({ targetURL }) => {
      if (!targetURL) return
      const url = new URL(targetURL)
      if (url.origin !== window.location.origin) return
      const href = `${url.pathname}${url.search}${url.hash}`
      if (href === `${window.location.pathname}${window.location.search}`)
        return
      void router.navigate({ href })
    })
  }, [router])
}
