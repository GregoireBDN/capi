import { guideInk } from '@capi/shared/bank-guides'
import { bankLogo } from '@capi/shared/bank-logos'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { View } from 'react-native'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { PLACE_LOGOS } from '#/lib/place-logos'
import { useTheme } from '#/lib/theme'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'

/** The picture the app carries for a place, a bank's own when it is one. */
function logoOf(place: CryptoPlace): number | null {
  if (place.logo) return PLACE_LOGOS[place.logo]
  const bank = bankLogo(place.name)
  return bank ? BANK_LOGOS[bank] : null
}

/**
 * The logo of a platform or a wallet, one of those Capi carries itself
 * (never fetched from it), else its initials on its colour.
 */
export function PlaceMark({
  place,
  size = 40,
}: {
  place: CryptoPlace
  size?: number
}) {
  const theme = useTheme()
  const logo = logoOf(place)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderWidth: 1,
        borderColor: theme.track,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: logo ? '#ffffff' : place.color,
      }}
    >
      {logo ? (
        <Image source={logo} style={{ width: '100%', height: '100%' }} />
      ) : (
        <T
          size={size * 0.38}
          weight={600}
          color={guideInk(place.color)}
          allowFontScaling={false}
        >
          {place.initials}
        </T>
      )}
    </View>
  )
}
