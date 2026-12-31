import { useSyncExternalStore } from 'react'
import { CloudOffIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { CHROME_DISC } from '#/components/app-shell'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/**
 * A crossed-out cloud beside the eye while the browser has no network (the
 * owner's « En simple icône », #1295): pages still open at once, with their
 * skeletons until the network is back, and this says why they stay so.
 */
export function OfflineMark() {
  const offline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  )
  if (!offline) return null
  return (
    <span
      role="img"
      data-head-key="offline"
      aria-label="Hors ligne"
      title="Hors ligne"
      className={cn(
        CHROME_DISC,
        'text-muted-foreground grid place-items-center rounded-full [&_svg]:size-[20px]',
      )}
    >
      <CloudOffIcon aria-hidden />
    </span>
  )
}
