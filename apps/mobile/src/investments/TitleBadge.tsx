import { titleLetter, titleLogo } from '@capi/shared/title-logos'
import type { TitleLogo } from '@capi/shared/title-logos'
import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import type { MoneyBadge } from '#/amount/MoneyBadge'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { useCovering } from '#/lib/covering'
import { pale, useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
import { TITLE_PICTURES } from '#/lib/title-pictures'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'
import { TITLE_TILES } from './title-marks.gen'

/** In a list, and at the head of what is asked about one. */
const SIZES = { row: 44, head: 56 }

/** The logo itself, as wide as its tile. */
function Logo({ logo, size }: { logo: TitleLogo; size: number }) {
  const covering = useCovering() !== null
  if (logo.from === 'mark')
    return (
      <SvgXml
        xml={TITLE_TILES[logo.slug]}
        width={size}
        height={size}
        opacity={covering ? 0 : 1}
      />
    )
  return (
    <Image
      source={
        logo.from === 'bank' ? BANK_LOGOS[logo.slug] : TITLE_PICTURES[logo.slug]
      }
      style={{ width: size, height: size }}
    />
  )
}

/**
 * A share's or a fund's logo on its tile, as a bank's (#1955), bundled with
 * the app and never fetched: the logos are made for white, in both themes.
 * Without one, its first letter on pale blue. `round`, as wide as given: the
 * badge of a money panel.
 */
export function TitleBadge({
  title,
  size: wanted = 'row',
  round = false,
}: {
  title: { isin: string; name: string }
  size?: keyof typeof SIZES | number
  round?: boolean
}) {
  const theme = useTheme()
  const logo = titleLogo(title)
  const size = typeof wanted === 'number' ? wanted : SIZES[wanted]
  // Large, it stands on a page as pale as its tint: white, as a logo.
  const white = logo !== null || size > SIZES.row
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.28,
        borderWidth: white ? 1 : 0,
        borderColor: 'rgba(0, 0, 0, 0.1)',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: white
          ? '#ffffff'
          : pale(theme.primary, theme.card, theme),
      }}
    >
      {logo ? (
        <Logo logo={logo} size={size} />
      ) : (
        <T
          size={size * 0.42}
          weight={600}
          color={white ? colors.light.primary : theme.primary}
          allowFontScaling={false}
        >
          {titleLetter(title.name)}
        </T>
      )}
    </View>
  )
}

/** The same in a panel's badge or in a list of choices, as wide as it is. */
export const titleBadge = (title: {
  isin: string
  name: string
}): Pick<MoneyBadge, 'color' | 'picture'> => ({
  color: '#ffffff',
  picture: (size) => <TitleBadge title={title} size={size} round />,
})
