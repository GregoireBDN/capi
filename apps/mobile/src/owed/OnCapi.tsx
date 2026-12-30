import { Link2 } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/**
 * « Sur Capi »: the contact is linked to a Capi user (#561), told apart at
 * a glance in Contacts and in their editor (#1783).
 */
export function OnCapi() {
  const theme = useTheme()
  return (
    <View
      style={{
        height: 26,
        gap: 6,
        paddingLeft: 4,
        paddingRight: 11,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <Link2 size={11} color={theme.onPrimary} strokeWidth={2.8} />
      </View>
      <T
        size={14.5}
        weight={600}
        color={theme.primary}
        allowFontScaling={false}
      >
        Sur Capi
      </T>
    </View>
  )
}
