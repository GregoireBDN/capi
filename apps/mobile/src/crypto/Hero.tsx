import {
  cryptoCurve,
  cryptoMonthEnds,
  putAndGained,
} from '@capi/shared/crypto-portfolio'
import type { CryptoPeriod } from '@capi/shared/crypto-portfolio'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { historyQuery } from '#/lib/queries'
import { mix, night, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { PillChoice } from '#/ui/PillChoice'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'

/** A part of the bar: its word over its amount, never narrower than them. */
function GainPart({
  name,
  amount,
  cents,
  color,
  ink,
}: {
  name: string
  amount: string
  cents: number
  color: string
  ink: string
}) {
  return (
    <View
      style={{
        flexBasis: 'auto',
        flexGrow: Math.max(cents, 1),
        justifyContent: 'center',
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: color,
      }}
    >
      <T
        size={14}
        weight={600}
        color={ink}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ opacity: 0.8 }}
      >
        {name}
      </T>
      <T
        size={21}
        weight={700}
        color={ink}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {amount}
      </T>
    </View>
  )
}

/**
 * What was put in, pale, then what it gained, in blue, or lost, in night
 * blue, each word over its amount in one tall bar (the owner, 2027-01-02,
 * #2006), the web's.
 */
function GainBar({ totals }: { totals: CryptoPortfolioDto['totals'] }) {
  const theme = useTheme()
  const bar = putAndGained(totals)
  if (bar === null) return null
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={bar.label}
      style={{
        flexDirection: 'row',
        gap: 4,
        minHeight: 68,
        marginHorizontal: 5,
        marginBottom: 4,
        borderRadius: 22,
        overflow: 'hidden',
      }}
    >
      <GainPart
        name={bar.beforeName}
        amount={bar.before}
        cents={bar.keptCents}
        color={mix(theme.primary, theme.background, 0.25)}
        ink={theme.foreground}
      />
      {bar.changeCents > 0 && (
        <GainPart
          name={bar.changeName}
          amount={bar.change}
          cents={bar.changeCents}
          color={bar.lost ? night(theme.primary) : theme.primary}
          ink={bar.lost ? '#ffffff' : theme.onPrimary}
        />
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
