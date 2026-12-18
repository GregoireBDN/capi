import type { PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'

/**
 * The year in one thick bar (replaces the two small totals): net taxable
 * written in its fill, the gross at the end of the track, their names
 * above.
 */
export function YearBar({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  const { grossCents, netTaxableCents } = data.totals
  const share = grossCents > 0 ? Math.min(netTaxableCents / grossCents, 1) : 0
  return (
    <div className="space-y-1 px-1">
      <p
        aria-hidden
        className="text-muted-foreground flex justify-between text-[0.75rem]"
      >
        <span>Net imposable</span>
        <span>Brut {data.year}</span>
      </p>
      <div
        role="img"
        aria-label={`${data.year} : net imposable ${formatWholeEuros(netTaxableCents)} sur ${formatWholeEuros(grossCents)} brut`}
        className="bg-card flex h-11 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
      >
        <span
          aria-hidden
          className="bg-primary text-primary-foreground flex min-w-max items-center rounded-2xl px-3"
          style={{ flex: `${share} 1 0%` }}
        >
          {formatWholeEuros(netTaxableCents)}
        </span>
        <span
          aria-hidden
          className="flex min-w-max items-center justify-end px-3"
          style={{ flex: `${1 - share} 1 0%` }}
        >
          {formatWholeEuros(grossCents)}
        </span>
      </div>
    </div>
  )
}
