import { syncWords } from '@capi/shared/sync-all'
import type { SyncFace } from '@capi/shared/sync-all'
import { Check, ChevronRight, RotateCw } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 58
const COUNT = 32

/**
 * The home screen's key (#1831), one height in every state so nothing moves
 * under the finger: pale while it reads and when there is nothing to do,
 * blue once operations wait to be confirmed.
 */
export function SyncKeyFace({
  face,
  opens,
  busy,
  filled,
  onPress,
}: {
  face: NonNullable<SyncFace>
  /** Whether a press opens the steps. */
  opens: boolean
  busy: boolean
  /** From 0 to 1, while it reads. */
  filled: number
  onPress: () => void
}) {
  const theme = useTheme()
  const news = face.kind === 'news'
  const count = news ? face.operations : 0
  const words = syncWords(face)
  const pressed = opens || face.kind === 'again'
  const ink = news ? theme.onPrimary : theme.foreground
  return (
    <Press
      sink={0.98}
      disabled={!pressed || busy}
      accessibilityRole={pressed ? 'button' : 'text'}
      accessibilityLabel={count > 0 ? `${count} ${words.toLowerCase()}` : words}
      accessibilityState={{ busy: busy || face.kind === 'reading' }}
      onPress={onPress}
      style={{
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingHorizontal: 20,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
        backgroundColor: news ? theme.primary : theme.band,
        boxShadow: news ? theme.shadow : undefined,
      }}
    >
      {/* Fills as the accounts come, one after the other. */}
      {face.kind === 'reading' && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: `${filled * 100}%`,
            backgroundColor: theme.primary,
            opacity: 0.1,
          }}
        />
      )}
      {count > 0 ? <Count value={count} /> : <State kind={face.kind} />}
      <T
        weight={600}
        color={ink}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ flex: 1 }}
      >
        {words}
      </T>
      {busy && <ActivityIndicator color={ink} />}
      {opens && !busy && <ChevronRight size={22} color={ink} />}
    </Press>
  )
}

/** How many operations wait, on a disc in the key's own ink. */
function Count({ value }: { value: number }) {
  const theme = useTheme()
  return (
    <View
      style={{
        minWidth: COUNT,
        height: COUNT,
        borderRadius: COUNT / 2,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.onPrimary,
      }}
    >
      <T
        weight={700}
        size={18}
        color={theme.primary}
        tabular
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {value}
      </T>
    </View>
  )
}

function State({ kind }: { kind: NonNullable<SyncFace>['kind'] }) {
  const theme = useTheme()
  switch (kind) {
    case 'reading':
      return <ActivityIndicator color={theme.primary} />
    case 'again':
      return <RotateCw size={22} color={theme.primary} />
    case 'upToDate':
      return <Check size={22} color={theme.primary} />
    case 'news':
      return null
  }
}
