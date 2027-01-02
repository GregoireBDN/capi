import type { PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'

/** The year's gross and net taxable, one line each in a white card (#2007). */
export function YearTotals({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  const { grossCents, netTaxableCents } = data.totals
  const lines = [
    { name: `Brut ${data.year}`, cents: grossCents },
    { name: 'Net imposable', cents: netTaxableCents },
  ]
  return (
    <dl className="card-surface rounded-card space-y-3 px-4 py-4 text-sm">
      {lines.map(({ name, cents }) => (
        <div key={name} className="flex justify-between gap-3">
          <dt>{name}</dt>
          <dd className="font-bold whitespace-nowrap tabular-nums">
            {formatWholeEuros(cents)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
