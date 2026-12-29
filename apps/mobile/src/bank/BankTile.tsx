import { bankLogo } from '@capi/shared/bank-logos'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { Image } from '#/ui/covered'

const SIZE = 44

/** The bank's logo on a white tile, or its initial when Capi has none. */
export function BankTile({ name }: { name: string }) {
  const theme = useTheme()
  const logo = bankLogo(name)
  if (!logo) return <Disc monogram={name} color={theme.primary} size={SIZE} />
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: theme.track,
        backgroundColor: '#ffffff',
        overflow: 'hidden',
      }}
    >
      <Image
        source={BANK_LOGOS[logo]}
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  )
}
