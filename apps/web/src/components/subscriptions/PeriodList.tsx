import { OptionRow } from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import {
  PAY_PERIODS,
  periodKey,
  periodLabel,
  periodMonthlyCents,
  periodsWith,
} from '@capi/shared/subscription-follow'
import type { PayPeriod } from '@capi/shared/subscription-follow'

/**
 * How often a subscription is paid, one question for every case (the
 * owner's « Une liste », 2026-12-30; it was a rhythm, then a term for one
 * « payé d'avance »): a row each, with what it comes to a month.
 */
export function PeriodList({
  value,
  onPick,
  amountCents,
  offered = PAY_PERIODS,
  detected,
}: {
  /** Null while none is chosen. */
  value: PayPeriod | null
  onPick: (value: PayPeriod) => void
  /** What is paid each period, positive cents: each row's cost a month. */
  amountCents?: number
  offered?: readonly PayPeriod[]
  /** The period the detection found: its row says so. */
  detected?: PayPeriod
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Rythme"
      className="card-surface rounded-card overflow-hidden py-1.5"
    >
      {periodsWith(value, offered).map((period) => (
        <OptionRow
          key={periodKey(period)}
          tone="tint"
          selected={period === value}
          label={periodLabel(period)}
          detail={period === detected ? 'Détecté' : undefined}
          trailing={
            amountCents !== undefined && (
              <span
                className={
                  period === value
                    ? 'text-[15px] font-semibold whitespace-nowrap tabular-nums'
                    : 'text-muted-foreground text-[15px] whitespace-nowrap tabular-nums'
                }
              >
                {formatCents(periodMonthlyCents(amountCents, period))}
                {/* Under 360px the name stays whole: the card says « / mois ». */}
                <span className="max-[359px]:hidden"> / mois</span>
              </span>
            )
          }
          onClick={() => onPick(period)}
        />
      ))}
    </div>
  )
}
