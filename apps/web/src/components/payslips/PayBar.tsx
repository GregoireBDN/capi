import { cn } from '@capi/ui'
import { formatWholeEuros } from '#/lib/money'

/**
 * Where a gross pay goes (#791, the owner's « B · Barres »): net paid green,
 * income tax amber, the rest (social charges) grey. `max` scales the bar
 * against the year's largest gross.
 */
export function PayBar({
  gross,
  tax,
  paid,
  max = gross,
  className,
}: {
  gross: number
  beforeTax?: number
  tax: number
  paid: number
  max?: number
  className?: string
}) {
  const share = (cents: number) => `${Math.max(0, (cents / gross) * 100)}%`
  return (
    <div
      role="img"
      aria-label={`Brut ${formatWholeEuros(gross)} : net payé ${formatWholeEuros(paid)}, impôt ${formatWholeEuros(tax)}`}
      className={cn('flex h-2.5 overflow-hidden rounded-full', className)}
      style={{ width: `${Math.min(1, gross / Math.max(1, max)) * 100}%` }}
    >
      <span className="bg-chart-income h-full" style={{ width: share(paid) }} />
      <span className="bg-warning h-full" style={{ width: share(tax) }} />
      <span className="bg-muted-foreground/35 h-full flex-1" />
    </div>
  )
}
