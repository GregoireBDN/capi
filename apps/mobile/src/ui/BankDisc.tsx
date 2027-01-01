import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
import { Image } from '#/ui/covered'

/**
 * The bank's logo on a white disc, in both themes (the
 * logos are made for white); without a logo, `icon`.
 */
export function BankDisc({
  name,
  icon: Icon,
  size: disc = 40,
}: {
  name: string
  icon: LucideIcon
  size?: number
}) {
  const theme = useTheme()
  const logo = bankLogo(name)
  const size = logo && logoFillsDisc(logo) ? disc : disc * 0.7
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: disc,
        height: disc,
        borderRadius: disc / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
        boxShadow: theme.shadow,
      }}
    >
      {logo ? (
        <Image
          source={BANK_LOGOS[logo]}
          style={{ width: size, height: size }}
        />
      ) : (
        <Icon size={disc / 2} color={colors.light.primary} />
      )}
    </View>
  )
}
