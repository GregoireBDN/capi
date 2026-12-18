import { Legend } from '@capi/ui'
import type { ReactNode } from 'react'
import type { PayslipDto, PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { barOf } from './payslip-cascade'
import { PAY_COLOURS } from './PayslipSheet'

const BAR =
  'flex h-11 gap-0.5 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums [&>span]:flex [&>span]:items-center'

/**
 * Under the latest payslip's net (the owner, 2026-12-18: « plus visuel »):
 * its gross as one thick bar, net green with « 77 % » written in it, then
 * contributions, meal vouchers and tax in their colours, then the gross
 * line and the legend.
 */
export function PayTalkBar({
  payslip,
  children,
}: {
  payslip: PayslipDto
  /** Between the bar and its legend: « brut 3 900 € · ✓ 27 nov. ». */
  children?: ReactNode
}) {
  const gross = Math.max(payslip.grossCents, 1)
  const { paid, contributions, resto, tax } = barOf(payslip)
  const share = Math.round((paid / gross) * 100)
  const rest = [
    {
      key: 'contributions',
      cents: contributions,
      color: PAY_COLOURS.contributions,
    },
    { key: 'resto', cents: resto, color: PAY_COLOURS.resto },
    { key: 'tax', cents: tax, color: PAY_COLOURS.tax },
  ].filter((p) => p.cents > 0)
  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={`Brut ${formatWholeEuros(payslip.grossCents)} : net payé ${share} %, cotisations ${formatWholeEuros(contributions)}, titres-restaurant ${formatWholeEuros(resto)}, impôt ${formatWholeEuros(tax)}`}
        className={BAR}
      >
        <span
          aria-hidden
          // Dark ink on the vivid green, in light and dark.
          className="text-card-foreground dark:text-background min-w-max px-3"
          style={{ flex: `${paid} 1 0%`, background: PAY_COLOURS.paid }}
        >
          {share} %
        </span>
        {rest.map((part) => (
          <span
            key={part.key}
            aria-hidden
            className="min-w-1.5"
            style={{ flex: `${part.cents} 1 0%`, background: part.color }}
          />
        ))}
      </div>
      {children}
      <Legend
        className="gap-x-4 px-1"
        items={[
          { label: 'Net', color: PAY_COLOURS.paid, marker: 'square' },
          {
            label: 'Cotisations',
            color: PAY_COLOURS.contributions,
            marker: 'square',
          },
          { label: 'Resto', color: PAY_COLOURS.resto, marker: 'square' },
          { label: 'Impôt', color: PAY_COLOURS.tax, marker: 'square' },
        ]}
      />
    </div>
  )
}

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
