import type { PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'

/**
 * The year's gross and net taxable, label above value, on the page (E,
 * #1095: a summary is never a card).
 */
export function YearTotals({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  return (
    <dl className="grid grid-cols-2 items-start gap-2.5 px-1 pt-2">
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
      <dd className="text-lg font-semibold whitespace-nowrap tabular-nums">
        {value}
      </dd>
    </div>
  )
}
