import type { PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'

/**
 * The year's gross and net taxable under the big figure, label above
 * value (« B · Tout sur la page », #1095: a summary is never a card).
 */
export function YearTotals({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  return (
    <dl className="flex flex-wrap items-start gap-x-6 gap-y-2 pt-1">
      <Figure
        label={`Brut ${data.year}`}
        value={formatWholeEuros(data.totals.grossCents)}
      />
      <Figure
        label="Net imposable"
        value={formatWholeEuros(data.totals.netTaxableCents)}
      />
    </dl>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground truncate text-[0.75rem]">{label}</dt>
      <dd className="text-lg font-bold whitespace-nowrap tabular-nums">
        {value}
      </dd>
    </div>
  )
}
