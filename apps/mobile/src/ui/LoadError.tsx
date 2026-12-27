import { RotateCw } from 'lucide-react-native'
import { errorKind } from '#/lib/error-kind'
import { NO_ANSWER_NOTES } from '#/lib/no-answer'
import { useNoAnswer } from '#/lib/use-no-answer'
import { ApiError } from '#/lib/session-fetch'
import { Button } from './Button'
import { ErrorScreen } from './ErrorScreen'

/**
 * A screen that could not be read, and trying again. No answer at all says
 * which of the two it is: the phone's network (« Hors ligne ») or the server
 * (« Capi ne répond pas »), each with what to do about it.
 */
export function LoadError({
  error,
  onRetry,
  busy,
}: {
  error: unknown
  onRetry: () => void
  busy: boolean
}) {
  const why = useNoAnswer()
  const status = error instanceof ApiError ? error.status : null
  const silent = status === 0
  return (
    <ErrorScreen
      kind={silent ? why : status === null ? 'unexpected' : errorKind(status)}
      note={silent ? NO_ANSWER_NOTES[why] : undefined}
    >
      <Button label="Réessayer" icon={RotateCw} onPress={onRetry} busy={busy} />
    </ErrorScreen>
  )
}
