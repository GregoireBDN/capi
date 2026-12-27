import launch from '../../assets/app/launch.png'
import launchDark from '../../assets/app/launch-dark.png'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, View } from 'react-native'
import { NO_ANSWER_NOTES } from '#/lib/no-answer'
import { useNoAnswer } from '#/lib/use-no-answer'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/** How long the server may stay silent before the screen says so. */
const QUIET_MS = 3000
/** The launch screen's mark, at its size: no jump when Capi takes over. */
const MARK = 120

/**
 * Capi opening, until the server says who is there (#1350): the launch
 * screen's mark, never an empty page. After a moment it says why it waits
 * (no network on the phone, or a silent server) while the try goes on.
 */
export function Opening() {
  const theme = useTheme()
  const why = useNoAnswer()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), QUIET_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.background,
      }}
    >
      <Image
        source={theme.dark ? launchDark : launch}
        accessible={false}
        resizeMode="contain"
        style={{ width: MARK, height: MARK }}
      />
      {/* Under the mark without moving it. */}
      <View
        style={{
          position: 'absolute',
          bottom: '22%',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {slow && (
          <>
            <ActivityIndicator color={theme.muted} />
            <T color={theme.muted} style={{ textAlign: 'center' }}>
              {NO_ANSWER_NOTES[why]}
            </T>
          </>
        )}
      </View>
    </View>
  )
}
