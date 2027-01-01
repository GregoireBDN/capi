import { Square, Volume2 } from 'lucide-react-native'
import { LISTEN } from '@capi/shared/answer-reader'
import { haptic } from '#/lib/haptics'
import { BesideKey } from './BesideKey'

/** « Écouter » (#1677), beside an answer; solid while it is read. */
export function ListenKey({
  isReading,
  onPress,
}: {
  isReading: boolean
  onPress: () => void
}) {
  return (
    <BesideKey
      icon={isReading ? Square : Volume2}
      label={isReading ? LISTEN.stop : LISTEN.start}
      on={isReading}
      onPress={() => {
        haptic.key()
        onPress()
      }}
    />
  )
}
