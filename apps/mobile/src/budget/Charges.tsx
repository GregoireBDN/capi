import { Check, Clock } from 'lucide-react-native'
import { View } from 'react-native'
import { chargeDay, chargeLabel } from '@capi/shared/budget'
import { formatWholeEuros } from '@capi/shared/money'
import type { BudgetFixedChargeDto } from '#/api/types.gen'
import { ink, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/**
 * The subscriptions and fixed charges of a budget (#999, « A · Liste dans la
 * carte »): one small row each, ✓ in the category's colour and the amount
 * once charged this month; a clock, the day and the amount, muted, while
 * still to come.
 */
export function Charges({
  charges,
  color,
}: {
  charges: readonly BudgetFixedChargeDto[]
  color: string | null
}) {
  const theme = useTheme()
  if (charges.length === 0) return null
  return (
    <View style={{ gap: 4 }}>
      {charges.map((charge) => {
        const Icon = charge.charged ? Check : Clock
        const tone = charge.charged ? theme.foreground : theme.muted
        return (
          <View
            key={`${charge.recurringItemId}-${charge.on}`}
            accessible
            accessibilityLabel={chargeLabel(charge)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            <Icon
              size={15}
              strokeWidth={2.4}
              color={
                charge.charged ? ink(color ?? theme.muted, theme) : theme.muted
              }
            />
            <T size={16.5} color={tone} numberOfLines={1} style={{ flex: 1 }}>
              {charge.name}
            </T>
            <T size={16.5} color={tone} tabular numberOfLines={1}>
              {charge.charged
                ? formatWholeEuros(charge.amountCents)
                : `le ${chargeDay(charge)} · ${formatWholeEuros(charge.amountCents)}`}
            </T>
          </View>
        )
      })}
    </View>
  )
}
