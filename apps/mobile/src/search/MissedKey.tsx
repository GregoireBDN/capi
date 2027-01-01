import { ThumbsDown } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { BesideKey } from './BesideKey'

/**
 * « Ça répond à côté » (#1715), beside an answer: a tester's only, like
 * « Un retour ».
 */
export function MissedKey({ onPress }: { onPress: () => void }) {
  const me = useMe()
  if (!me.data?.testerSince) return null
  return (
    <BesideKey
      icon={ThumbsDown}
      label="Ça répond à côté"
      onPress={() => {
        haptic.open()
        onPress()
      }}
    />
  )
}
