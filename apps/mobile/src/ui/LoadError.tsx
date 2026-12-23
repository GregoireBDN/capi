import { RotateCw } from 'lucide-react-native'
import { errorKind } from '#/lib/error-kind'
import { ApiError } from '#/lib/session-fetch'
import { Button } from './Button'
import { ErrorScreen } from './ErrorScreen'

/** A screen that could not be read, and trying again. */
export function LoadError({
  error,
  onRetry,
  busy,
}: {
  error: unknown
  onRetry: () => void
  busy: boolean
}) {
  const status = error instanceof ApiError ? error.status : null
  return (
    <ErrorScreen
      kind={status === null ? 'unexpected' : errorKind(status)}
      // No answer at all: on this phone, often Tailscale switched off.
      note={status === 0 ? 'Tailscale est allumé ?' : undefined}
    >
      <Button label="Réessayer" icon={RotateCw} onPress={onRetry} busy={busy} />
    </ErrorScreen>
  )
}
