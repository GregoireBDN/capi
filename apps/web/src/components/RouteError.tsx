import { useEffect, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { Button } from '@capi/ui'
import { ErrorScreen, errorKindOf } from '#/components/errors'

/**
 * Router error component (`defaultErrorComponent`): shown when a route guard
 * or loader fails, e.g. an in-app navigation while the phone is offline (the
 * service worker's `offline.html` only covers full page loads).
 *
 * "Réessayer" re-runs the guards and loaders of the requested page
 * (`router.invalidate()` also resets this boundary). For a network error it
 * also retries by itself when the browser comes back online. The error's own
 * message is never shown: it is in English and may come from the API.
 */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)
  const kind = errorKindOf(error)
  const offline = kind === 'offline'

  const retry = () => {
    setRetrying(true)
    void router.invalidate().finally(() => {
      setRetrying(false)
    })
  }

  useEffect(() => {
    if (!offline) return
    const onOnline = () => {
      void router.invalidate()
    }
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('online', onOnline)
    }
  }, [offline, router])

  return (
    <ErrorScreen
      kind={kind}
      heading="h1"
      action={
        <Button type="button" size="lg" onClick={retry} loading={retrying}>
          Réessayer
        </Button>
      }
      secondary={offline && <OpenOffline />}
    />
  )
}

/**
 * Capi without a connection (#1295) opens on a full load, which the service
 * worker answers: nothing to offer without one.
 */
function OpenOffline() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(
      'serviceWorker' in navigator &&
        navigator.serviceWorker.controller !== null,
    )
  }, [])
  if (!ready) return null
  return (
    <Button
      type="button"
      variant="secondary"
      outline
      onClick={() => window.location.reload()}
    >
      Continuer hors ligne
    </Button>
  )
}
