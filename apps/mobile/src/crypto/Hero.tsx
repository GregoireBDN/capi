import {
  cryptoCurve,
  cryptoMonthEnds,
  putAndGained,
} from '@capi/shared/crypto-portfolio'
import type { CryptoPeriod } from '@capi/shared/crypto-portfolio'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { TrendingDown, TrendingUp } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { historyQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { PillChoice } from '#/ui/PillChoice'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'

/** A part of the bar is never narrower than its amount. */
const PART = {
  flexBasis: 'auto',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
  borderRadius: 24,
  paddingHorizontal: 14,
} as const
/** Under this width « mis » gives its room to the amounts. */
const NARROW = 360

/**
 * What was put in, pale, then what it gained, each amount in its part of one
 * thick bar like `FlowBar` (the owner, 2027-01-02, #2006), the web's.
 */
function GainBar({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const theme = useTheme()
  const small = useWindowDimensions().width <= NARROW
  const bar = putAndGained(totals)
  if (bar === null) return null
  const Trend = bar.lost ? TrendingDown : TrendingUp
  const tint = (share: number) => mix(theme.primary, theme.background, share)
  const ink = bar.lost ? theme.foreground : theme.onPrimary
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={bar.label}
      style={{
        flexDirection: 'row',
        gap: 4,
        minHeight: 48,
        marginBottom: 4,
        paddingHorizontal: 5,
      }}
    >
      <View
        style={{
          ...PART,
          flexGrow: Math.max(bar.keptCents, 1),
          backgroundColor: tint(0.25),
        }}
      >
        <T weight={700} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
          {bar.before}
        </T>
        {bar.whole && !small && (
          <T weight={500} maxFontSizeMultiplier={TIGHT_TEXT}>
            mis
          </T>
        )}
      </View>
      {bar.changeCents > 0 && (
        <View
          style={{
            ...PART,
            flexGrow: bar.changeCents,
            justifyContent: 'flex-end',
            backgroundColor: bar.lost ? tint(0.1) : theme.primary,
          }}
        >
          <Trend size={18} color={ink} strokeWidth={2.4} />
          <T
            weight={700}
            tabular
            color={ink}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {bar.change}
          </T>
        </View>
      )}
    </View>
  )
}

/** While the curve is touched: what the period gained up to that day. */
function TouchedAside({ gain, label }: { gain: number | null; label: string }) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'flex-end' }}>
      {gain !== null && (
        <T weight={600} tabular>
          {formatSignedWholeEuros(gain)}
        </T>
      )}
      <T size={16.5} weight={500} color={theme.muted}>
        {label}
      </T>
    </View>
  )
}

/**
 * The top of the Crypto page (#295), the web's (#2006): the value as the
 * big figure on the page, without a label, what was put in and gained as
 * one bar, then the month ends as a curve in a white card, its periods
 * under it; touched, the curve moves the big figure, the date and the
 * period's gain beside it. The month ends come from the dashboard's
 * history, today's value closes the curve: nothing recomputed.
 */
export function Hero({ data }: { data: CryptoPortfolioDto }) {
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
  return (
    <View style={{ gap: 8 }}>
      <BigFigure
        name="Crypto"
        value={formatWholeEuros(shown.cents)}
        aside={
          active !== null && <TouchedAside gain={gain} label={shown.label} />
        }
      >
        <GainBar totals={data.totals} />
      </BigFigure>
      {points.length > 2 && (
        <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
          <TouchCurve
            label="Valeur de vos cryptos en fin de mois"
            points={points}
            active={active}
            onActive={setActive}
          />
        </Card>
      )}
      {points.length > 2 && periods.length > 1 && (
        <PillChoice
          label="Période du graphique"
          options={periods}
          value={period}
          onChange={(next) => {
            setPicked(next)
            setActive(null)
          }}
        />
      )}
    </View>
  )
}
