import { ThumbsDownIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { useAuth } from '#/lib/auth-context'
import { BESIDE, BESIDE_PALE } from './ListenKey'

/**
 * « Ça répond à côté » (#1715), beside an answer: a tester's only, like
 * « Un retour ».
 */
export function MissedKey({ onPress }: { onPress: () => void }) {
  const { user } = useAuth()
  if (!user?.testerSince) return null
  return (
    <button
      type="button"
      aria-label="Ça répond à côté"
      title="Ça répond à côté"
      onClick={onPress}
      className={cn(BESIDE, BESIDE_PALE)}
    >
      <ThumbsDownIcon aria-hidden />
    </button>
  )
}
