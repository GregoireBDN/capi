import { ThumbsDownIcon } from 'lucide-react'
import { useAuth } from '#/lib/auth-context'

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
      className="bg-primary/10 text-primary touch-hitbox active:bg-primary/20 focus-visible:ring-ring/85 md:hover:bg-primary/15 relative grid size-[36px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-3 [&_svg]:size-[18px]"
    >
      <ThumbsDownIcon aria-hidden />
    </button>
  )
}
