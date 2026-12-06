import { cn } from '@capi/ui'
import type { PayslipDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { barOf } from './payslip-cascade'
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
  const share = (cents: number) => `${Math.max(0, (cents / gross) * 100)}%`
  return (
    <div
      role="img"
      aria-label={`Brut ${formatWholeEuros(gross)} : net payé ${formatWholeEuros(paid)}, cotisations ${formatWholeEuros(contributions)}, titres-restaurant ${formatWholeEuros(resto)}, impôt ${formatWholeEuros(tax)}`}
      className={cn('flex h-2.5 overflow-hidden rounded-full', className)}
      style={{ width: `${Math.min(1, gross / Math.max(1, max)) * 100}%` }}
    >
      <span
        className="h-full"
        style={{ width: share(paid), background: PAY_COLOURS.paid }}
      />
      <span
        className="h-full"
        style={{
          width: share(contributions),
          background: PAY_COLOURS.contributions,
        }}
      />
      <span
        className="h-full"
        style={{ width: share(resto), background: PAY_COLOURS.resto }}
      />
      <span className="h-full flex-1" style={{ background: PAY_COLOURS.tax }} />
    </div>
  )
}
