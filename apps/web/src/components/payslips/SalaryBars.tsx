import { Legend } from '@capi/ui'
import type { PayslipDto, PayslipYearDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { barOf } from './payslip-cascade'
import { PAY_COLOURS } from './PayslipSheet'

const BAR =
  'flex h-11 gap-0.5 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums [&>span]:flex [&>span]:items-center'

/**
 * The latest gross as one thick bar (« B · Vrai bouton bleu », 2026-12-18):
 * « 2 985 € versés » written in the green, the contributions' amount in the
 * blue when it fits, meal vouchers and tax in their colours with their
 * amounts in the legend under it, which names every colour.
 */
export function PayTalkBar({ payslip }: { payslip: PayslipDto }) {
  const gross = Math.max(payslip.grossCents, 1)
  const { paid, contributions, resto, tax } = barOf(payslip)
  const parts = [
    {
      key: 'contributions',
      cents: contributions,
      color: PAY_COLOURS.contributions,
      // Written in the bar only when it is wide enough.
      words: contributions / gross >= 0.14,
    },
    { key: 'resto', cents: resto, color: PAY_COLOURS.resto, words: false },
    { key: 'tax', cents: tax, color: PAY_COLOURS.tax, words: false },
  ].filter((p) => p.cents > 0)
  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={`Brut ${formatWholeEuros(payslip.grossCents)} : net payé ${formatWholeEuros(paid)}, cotisations ${formatWholeEuros(contributions)}, titres-restaurant ${formatWholeEuros(resto)}, impôt ${formatWholeEuros(tax)}`}
        className={BAR}
      >
        <span
          aria-hidden
          // Dark ink on the vivid green, in light and dark.
          className="text-card-foreground dark:text-background min-w-max px-3"
          style={{ flex: `${paid} 1 0%`, background: PAY_COLOURS.paid }}
        >
          {formatWholeEuros(paid)} versés
        </span>
        {parts.map((part) => (
          <span
            key={part.key}
            aria-hidden
            className={
              part.words
                ? 'min-w-max justify-center px-2 text-white'
                : 'min-w-1.5'
            }
            style={{ flex: `${part.cents} 1 0%`, background: part.color }}
          >
            {part.words && formatWholeEuros(part.cents)}
          </span>
        ))}
      </div>
      <Legend
        className="gap-x-4 px-1"
        items={[
          // Every colour of the bar, green too (the owner, 2026-12-18).
          { label: 'Net versé', color: PAY_COLOURS.paid, marker: 'square' },
          {
            label: 'Cotisations',
            color: PAY_COLOURS.contributions,
            marker: 'square',
          },
          ...(resto > 0
            ? [
                {
                  label: `Resto ${formatWholeEuros(resto)}`,
                  color: PAY_COLOURS.resto,
                  marker: 'square' as const,
                },
              ]
            : []),
          ...(tax > 0
            ? [
                {
                  label: `Impôt ${formatWholeEuros(tax)}`,
                  color: PAY_COLOURS.tax,
                  marker: 'square' as const,
                },
              ]
            : []),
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
