import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import type { LucideIcon } from 'lucide-react-native'
import { Image, View } from 'react-native'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'

const DISC = 40

/**
 * On a pale blue card: the bank's logo on a white disc, in both themes (the
 * logos are made for white); without a logo, `icon`.
 */
export function BankDisc({
  name,
  icon: Icon,
}: {
  name: string
  icon: LucideIcon
}) {
  const theme = useTheme()
  const logo = bankLogo(name)
  const size = logo && logoFillsDisc(logo) ? DISC : 28
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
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
        <Icon size={20} color={colors.light.primary} />
      )}
    </View>
  )
}
