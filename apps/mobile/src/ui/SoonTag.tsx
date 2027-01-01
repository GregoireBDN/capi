import { SOON } from '@capi/shared/module-settings'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from './T'

/** « Bientôt », in the place of a row's arrow or switch: not open yet. */
export function SoonTag() {
  const theme = useTheme()
  return (
    <View
      style={{
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 3,
        backgroundColor: theme.track,
      }}
    >
      <T size={14} weight={600} color={theme.muted}>
        {SOON}
      </T>
    </View>
  )
}
