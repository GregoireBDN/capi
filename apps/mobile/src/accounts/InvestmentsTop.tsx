import { formatSignedRate, gainTone, signedCents } from '@capi/shared/accounts'
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { CircleDashed, TrendingDown, TrendingUp } from 'lucide-react-native'
import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import type { InvestmentsTotalsDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { gainColor } from './tones'

const RING = 68
const STROKE = 7

/**
 * The investments' top (#944, the owner's « C · Anneau »): their total as
 * the figure, the result's rate in a ring beside it, the result in one
 * coloured line under it.
 */
export function InvestmentsTop({
  totalCents,
  totals,
}: {
  totalCents: number
  totals: InvestmentsTotalsDto | undefined
}) {
  const theme = useTheme()
  const gain = totals?.gainCents ?? null
  const rate = totals?.returnRate ?? null
  const color = gainColor(gainTone(gain), theme)
  const Trend = gain !== null && gain < 0 ? TrendingDown : TrendingUp
  return (
    <BigFigure
      size="card"
      value={formatCents(totalCents)}
      aside={rate !== null && <RateRing rate={rate} color={color} />}
    >
      {gain !== null && (
        <View
          accessible
          accessibilityLabel={`Résultat ${signedCents(gain)}`}
          style={{
            gap: 6,
            marginTop: -6,
            paddingHorizontal: 5,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Trend size={18} color={color} />
          <T size={16.5} weight={600} tabular color={color}>
            {signedCents(gain)}
          </T>
        </View>
      )}
    </BigFigure>
  )
}

/** The result's rate written in a ring filled as far as it goes. */
function RateRing({ rate, color }: { rate: number; color: string }) {
  const theme = useTheme()
  const radius = (RING - STROKE) / 2
  const turn = 2 * Math.PI * radius
  const share = Math.min(Math.abs(rate), 1)
  return (
    <View
      accessible
      accessibilityLabel={`Résultat ${formatSignedRate(rate)}`}
      style={{
        width: RING,
        height: RING,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={RING} height={RING} style={{ position: 'absolute' }}>
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={radius}
          fill="none"
          stroke={theme.track}
          strokeWidth={STROKE}
        />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${share * turn} ${turn}`}
          rotation={-90}
          origin={`${RING / 2}, ${RING / 2}`}
        />
      </Svg>
      <T
        size={14}
        weight={700}
        tabular
        color={color}
        numberOfLines={1}
        adjustsFontSizeToFit
        allowFontScaling={false}
        style={{ maxWidth: RING - 2 * STROKE - 6 }}
      >
        {formatSignedRate(rate)}
      </T>
    </View>
  )
}

/**
 * « ◌ 3 » at the end of the investments' title: the accounts without an
 * amount paid in, left out of the result. A tap says it in words.
 */
export function LeftOut({ totals }: { totals: InvestmentsTotalsDto }) {
  const theme = useTheme()
  const count = totals.withoutContributionsCount
  if (totals.gainCents === null || count === 0) return null
  const words = `Hors résultat : ${plural(count, 'compte')} sans montant investi`
  return (
    <Press
      accessibilityLabel={words}
      onPress={() => {
        haptic.key()
        toast({ text: words })
      }}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <View
        style={{
          gap: 5,
          borderRadius: 14,
          paddingHorizontal: 10,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.fill,
        }}
      >
        <CircleDashed size={16} color={theme.muted} />
        <T
          size={15}
          weight={600}
          tabular
          color={theme.muted}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {count}
        </T>
      </View>
    </Press>
  )
}
