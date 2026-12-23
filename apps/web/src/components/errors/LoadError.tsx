import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@capi/ui'
import { ROUTES } from '#/lib/routes'
import { ErrorScreen } from './ErrorScreen'
import { errorKindOf, isRetryable } from './error-kind'

/**
 * A page whose main data failed to load: the screen of that error, with
 * « Réessayer » when trying again can work and `fallback` (a way back, home by default)
 * when it can't. TanStack Query retries by itself when the network comes back.
 */
export function LoadError({
  error,
  onRetry,
  goneTitle,
  fallback = <HomeLink />,
  secondary,
}: {
  error: unknown
  onRetry: () => unknown
  /** What no longer exists, in a few words (« Compte introuvable »). */
  goneTitle?: string
  fallback?: ReactNode
  secondary?: ReactNode
}) {
  const [retrying, setRetrying] = useState(false)
  const kind = errorKindOf(error)

  const retry = () => {
    setRetrying(true)
    void Promise.resolve(onRetry()).finally(() => setRetrying(false))
  }

  return (
    <ErrorScreen
      kind={kind}
      title={kind === 'gone' ? goneTitle : undefined}
      action={
        isRetryable(kind) ? (
          <Button type="button" size="lg" onClick={retry} loading={retrying}>
            Réessayer
          </Button>
        ) : (
          fallback
        )
      }
      secondary={secondary}
    />
  )
}

/** `/` leads to each account's own home, the admin's included. */
export function HomeLink() {
  return (
    <Button asChild size="lg">
      <a href={ROUTES.home}>Accueil</a>
    </Button>
  )
}
