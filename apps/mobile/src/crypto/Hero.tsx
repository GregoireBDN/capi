import { formatSignedRate } from '@capi/shared/accounts'
import { assetColor } from '@capi/shared/crypto-colors'
import {
  cryptoCurve,
  cryptoMonthEnds,
  heroParts,
  partName,
  shareText,
  sinceBought,
} from '@capi/shared/crypto-portfolio'
import type { CryptoPeriod, SplitPart } from '@capi/shared/crypto-portfolio'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { TrendingDown, TrendingUp } from 'lucide-react-native'
import { useId, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { historyQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { PillChoice } from '#/ui/PillChoice'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'
import { CoinLogo } from './CoinLogo'
import { splitPalette } from './palette'

const WHITE = '#ffffff'
const SOFT = '#ffffffd9'
const RADIUS = 28
const EDGE = 16
/** The split bar's parts, white, each one paler than the larger before it. */
const PART_OPACITY = [1, 0.7, 0.45, 0.3, 0.2, 0.15]
/** Logos stacked at the card's corner, the largest parts first. */
const STACKED_LOGOS = 3
/** A phone this narrow keeps the room for the figure: fewer, smaller logos. */
const NARROW = 360

/** The card's colour: lighter at the top left, deeper at the bottom right. */
function Fill({ color }: { color: string }) {
  // A browser looks a gradient up by its id in the whole page.
  const id = useId()
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={mix(color, WHITE, 0.78)} />
          <Stop offset="0.45" stopColor={color} />
          <Stop offset="1" stopColor={mix(color, '#000000', 0.78)} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

/** The largest coins' logos, overlapping, at the card's top right. */
function LogoStack({ parts, small }: { parts: SplitPart[]; small: boolean }) {
  const count = small ? STACKED_LOGOS - 1 : STACKED_LOGOS
  return (
    <View style={{ flexDirection: 'row', paddingTop: 4 }}>
      {parts.slice(0, count).map((part, i) => (
        <View
          key={part.key}
          style={{ marginLeft: i > 0 ? -8 : 0, zIndex: count - i }}
        >
          <CoinLogo
            symbol={part.label}
            color={part.color}
            size={small ? 36 : 44}
            ring={WHITE}
          />
        </View>
      ))}
    </View>
  )
}

/** The split as a white bar and its shares written under it. */
function SplitLine({ parts }: { parts: SplitPart[] }) {
  const total = parts.reduce((sum, part) => sum + part.valueCents, 0)
  if (total <= 0) return null
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Répartition : ${parts
        .map((part) => `${partName(part)} ${shareText(part.valueCents, total)}`)
        .join(', ')}`}
      style={{ gap: 7 }}
    >
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {parts.map((part, i) => (
          <View
            key={part.key}
            style={{
              height: 10,
              minWidth: 10,
              borderRadius: 5,
              flexGrow: part.valueCents,
              flexBasis: 0,
              backgroundColor: WHITE,
              opacity: PART_OPACITY[Math.min(i, PART_OPACITY.length - 1)],
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        {parts.map((part) => (
          <T
            key={part.key}
            size={13.5}
            weight={600}
            color={SOFT}
            tabular
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {`${part.label} ${shareText(part.valueCents, total)}`}
          </T>
        ))}
      </View>
    </View>
  )
}

/**
 * What the coins gained since bought, as a white chip under the big
 * figure: the euros and the rate. Nothing when the cost is unknown.
 */
function SinceBoughtChip({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const since = sinceBought(totals)
  if (since === null) return null
  const Trend = since.rate < 0 ? TrendingDown : TrendingUp
  const gain = formatSignedWholeEuros(since.gainCents)
  const rate = formatSignedRate(since.rate)
  return (
    <View
      accessible
      accessibilityLabel={`Depuis l’achat : ${gain}, ${rate}`}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderRadius: 14,
        paddingHorizontal: 11,
        paddingVertical: 5,
        backgroundColor: '#ffffff33',
      }}
    >
      <Trend size={16} color={WHITE} />
      <T
        size={14.5}
        weight={700}
        color={WHITE}
        tabular
        allowFontScaling={false}
      >
        {gain}
      </T>
      <T size={14.5} weight={600} color={SOFT} tabular allowFontScaling={false}>
        {`· ${rate}`}
      </T>
    </View>
  )
}

/**
 * The top of the Crypto page (#295): a card in the largest coin's colours
 * (the owner's « L · Carte orange », #1095) with the value as the big
 * figure, what the coins gained since bought, their logos, the split and
 * the month ends as a curve across its foot; touched, the curve moves the
 * big figure and the label says the date and the period's gain. The periods
 * are blue pills under the card. The month ends come from the dashboard's
 * history, today's value closes the curve: nothing recomputed.
 */
export function Hero({ data }: { data: CryptoPortfolioDto }) {
  const theme = useTheme()
  const [picked, setPicked] = useState<CryptoPeriod>(12)
  const [active, setActive] = useState<number | null>(null)
  const history = useQuery(historyQuery)
  const ends = cryptoMonthEnds(history.data?.months ?? [])
  const { periods, period, points } = cryptoCurve(
    ends,
    data.totals.valueCents,
    picked,
  )
  const shown = points[active ?? points.length - 1] ?? points[points.length - 1]
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  const parts = heroParts(data, splitPalette(theme))
  // The largest coin's own colour (BTC orange); the app's blue without one.
  const first = parts.at(0)
  const base =
    first && assetColor(first.label) === first.color
      ? first.color
      : theme.primary
  const touched = active !== null
  const small = useWindowDimensions().width <= NARROW
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{ borderRadius: RADIUS, boxShadow: `0 18px 36px -18px ${base}` }}
      >
        <View
          style={{ borderRadius: RADIUS, overflow: 'hidden', paddingTop: EDGE }}
        >
          <Fill color={base} />
          <View style={{ paddingHorizontal: EDGE }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <T size={16.5} color={SOFT} tabular numberOfLines={1}>
                  {touched
                    ? gain === null
                      ? shown.label
                      : `${shown.label} · ${formatSignedWholeEuros(gain)}`
                    : 'Valeur'}
                </T>
                <T
                  size={small ? 46 : 56}
                  weight="figure"
                  color={WHITE}
                  tabular
                  maxFontSizeMultiplier={1}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                >
                  {formatWholeEuros(shown.cents)}
                </T>
              </View>
              {parts.length > 0 && <LogoStack parts={parts} small={small} />}
            </View>
            {/* While the curve is touched the label carries the period's
                gain: one gain at a time, and the card keeps its height. */}
            <View style={{ marginTop: 8, opacity: touched ? 0 : 1 }}>
              <SinceBoughtChip totals={data.totals} />
            </View>
            <View style={{ marginTop: 16, paddingBottom: EDGE }}>
              <SplitLine parts={parts} />
            </View>
          </View>
          {points.length > 2 && (
            <TouchCurve
              label="Valeur de vos cryptos en fin de mois"
              points={points}
              active={active}
              onActive={setActive}
              color={WHITE}
              rim={base}
            />
          )}
        </View>
      </View>
      {points.length > 2 && periods.length > 1 && (
        <PillChoice
          label="Période du graphique"
          options={periods}
          value={period}
          centred
          onChange={(next) => {
            setPicked(next)
            setActive(null)
          }}
        />
      )}
    </View>
  )
}
