import { assetColor, textOn } from '@capi/shared/crypto-colors'
import { View } from 'react-native'
import { Circle, Path, Svg, SvgXml, Text as SvgText } from 'react-native-svg'
import { useCovering } from '#/lib/covering'
import { useTheme } from '#/lib/theme'
import { COIN_LOGOS } from './coin-logos.gen'

const SIGNS: Record<string, string> = { BTC: '₿', EUR: '€', '€': '€' }
const RING = 3

/** The coin's sign or its ticker, centred in a 24-unit disc. */
function Glyph({ ticker, fill }: { ticker: string; fill: string }) {
  if (ticker === 'ETH')
    return (
      <>
        <Path d="M12 4.2 7.6 12 12 14.6 16.4 12z" fill="#ffffff" />
        <Path
          d="M12 15.6 7.6 13 12 19.8 16.4 13z"
          fill="#ffffff"
          opacity={0.8}
        />
      </>
    )
  const sign = SIGNS[ticker] as string | undefined
  const text = sign ?? ticker.slice(0, 4)
  // A sign is drawn white, as on the coins' own logos; a ticker takes the
  // readable ink.
  const ink = sign === undefined ? textOn(fill) : '#ffffff'
  const size = text.length > 3 ? 6.4 : text.length > 1 ? 8 : 14
  return (
    <SvgText
      x={12}
      y={12 + size * 0.35}
      textAnchor="middle"
      fontSize={size}
      fontWeight="800"
      fill={ink}
    >
      {text}
    </SvgText>
  )
}

/**
 * A coin as a disc (#1095, #1204): its own logo when the app has one,
 * bundled with it and never fetched, else its sign (€ for the euros
 * waiting) or its ticker on its colour. A ring of what it sits on lifts it
 * off a filled row.
 */
export function CoinLogo({
  symbol,
  color,
  size = 44,
  ring,
  flat = false,
}: {
  symbol: string
  /** Its part's colour in the split, else the coin's own colour. */
  color?: string
  size?: number
  /** The ring's colour: the card's without one. */
  ring?: string
  /** The disc alone, no ring nor shadow: a panel's badge has its own. */
  flat?: boolean
}) {
  const theme = useTheme()
  const ticker = symbol.trim().toUpperCase()
  const fill = color ?? assetColor(ticker) ?? theme.chartOther
  const covering = useCovering() !== null
  const logo = COIN_LOGOS[ticker] as string | undefined
  const edge = flat ? 0 : RING
  const inner = size - 2 * edge
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        padding: edge,
        backgroundColor: ring ?? theme.card,
        boxShadow: flat
          ? undefined
          : `0 4px 10px -4px ${assetColor(ticker) ?? fill}`,
      }}
    >
      {logo ? (
        <SvgXml
          xml={logo}
          width={inner}
          height={inner}
          opacity={covering ? 0 : 1}
        />
      ) : (
        <Svg width={inner} height={inner} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={12} fill={fill} />
          {!covering && <Glyph ticker={ticker} fill={fill} />}
        </Svg>
      )}
    </View>
  )
}
