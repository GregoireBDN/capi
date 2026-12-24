import { View } from 'react-native'
import { voucherWhenOf } from '@capi/shared/manual-entry'
import { formatCents } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import type { CardLimit } from './entry'

/**
 * What a card can still pay (#298, #941): the meal vouchers' 25 € a day with
 * what that day already took, or what is left on a gift card; then this
 * payment, red when it goes over.
 */
export function CardGauge({
  limit,
  cents,
  day,
  today,
}: {
  limit: CardLimit
  /** This payment. */
  cents: number
  day: string
  today: string
}) {
  const theme = useTheme()
  const { capCents, paidCents } = limit
  const left = Math.max(capCents - paidCents, 0)
  const over = cents > left
  return (
    <View style={{ gap: 6, paddingHorizontal: 6 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <T
          size={15.5}
          color={theme.muted}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {limit.daily
            ? `Plafond ${formatCents(capCents)} · ${voucherWhenOf(day, today)}`
            : 'Sur la carte'}
        </T>
        <T
          size={15.5}
          weight={600}
          tabular
          color={over ? theme.destructive : undefined}
          accessibilityRole={over ? 'alert' : undefined}
        >
          {over
            ? `${formatCents(left)} max`
            : `Reste ${formatCents(left - cents)}`}
        </T>
      </View>
      <SplitBar
        total={capCents}
        parts={[
          {
            key: 'paid',
            value: Math.min(paidCents, capCents),
            color: theme.muted,
            fill: 'pale',
          },
          {
            key: 'this',
            value: Math.min(cents, left),
            // Red here is an error: the card cannot pay that much.
            color: over ? theme.destructive : theme.primary,
          },
        ]}
      />
    </View>
  )
}
