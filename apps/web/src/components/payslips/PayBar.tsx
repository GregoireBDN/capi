import { cn, SplitBar } from '@capi/ui'
import type { PayslipDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { barOf } from '@capi/shared/payslip-cascade'
import { PAY_COLOURS } from './PayslipSheet'

/**
 * Where a gross pay goes (#791, #842): net paid, contributions, meal
 * vouchers, income tax, in the cascade's colours. `max` scales the bar
 * against the year's largest gross.
 */
export function PayBar({
  payslip,
  max = payslip.grossCents,
  className,
}: {
  payslip: PayslipDto
  max?: number
  className?: string
}) {
  const gross = payslip.grossCents
  const { paid, contributions, resto, tax } = barOf(payslip)
  return (
    <SplitBar
      label={`Brut ${formatWholeEuros(gross)} : net payé ${formatWholeEuros(paid)}, cotisations ${formatWholeEuros(contributions)}, titres-restaurant ${formatWholeEuros(resto)}, impôt ${formatWholeEuros(tax)}`}
      className={cn('h-2.5', className)}
      gap={false}
      track="none"
      // Scaled against the year's largest gross: the rest stays empty.
      total={Math.max(gross, max)}
      parts={[
        { key: 'paid', value: paid, color: PAY_COLOURS.paid },
        {
          key: 'contributions',
          value: contributions,
          color: PAY_COLOURS.contributions,
        },
        { key: 'resto', value: resto, color: PAY_COLOURS.resto },
        { key: 'tax', value: tax, color: PAY_COLOURS.tax },
      ]}
    />
  )
}
