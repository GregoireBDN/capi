import { cn, formatWholeEuros, Legend } from '@capi/ui'
import { LockIcon } from 'lucide-react'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { PeriodPill } from '#/components/month'

const R = 42
const C = 2 * Math.PI * R
/** A small gap between the two arcs, in the circle's units. */
const GAP = 1.2

const point = (share: number, radius: number) => {
  const angle = share * 2 * Math.PI - Math.PI / 2
  return { x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle) }
}

/**
 * The month's answer as a ring (owner's « C · L'anneau du mois »,
 * 2026-12-18): the ring is the month's income, orange for what was spent,
 * green for what was kept, the saved amount in its centre; the savings
 * target is a dashed tick where the green part would reach it. Income
 * and expenses are the legend under it. Read from the report, so a closed
 * month shows its frozen figures.
 */
export function SavingsRing({
  report,
  closed,
  period,
}: {
  report: MonthReportDto
  closed: boolean
  /** How far the month goes: the pill above the ring (#1089). */
  period?: MonthPeriodDto
}) {
  const { flow } = report
  const income = Math.max(flow.incomeCents, 0)
  const expense = Math.max(-flow.expenseCents, 0)
  const saved = flow.netCents
  const target = report.savingsTargetCents
  const whole = Math.max(income, expense, 1)
  const spentShare = Math.min(expense / whole, 1)
  const keptShare = saved > 0 && income > 0 ? saved / income : 0
  const targetShare =
    target !== null && target > 0 && target < income ? target / income : null
  const tick = targetShare === null ? null : 1 - targetShare
  return (
    <section aria-label="Le mois en bref" className="space-y-3">
      {(period || closed) && (
        <div className="flex items-center justify-between gap-2">
          <PeriodPill period={period} className="md:hidden" />
          {closed && (
            <span className="bg-primary/10 text-primary ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
              <LockIcon aria-hidden className="size-[0.65rem]" />
              Clôturé
            </span>
          )}
        </div>
      )}
      <div className="relative mx-auto aspect-square w-full max-w-[13rem]">
        <RingArcs spentShare={spentShare} keptShare={keptShare} tick={tick} />
        <RingCentre saved={saved} target={target} />
      </div>
      <Legend
        className="justify-center"
        items={[
          {
            label: 'Revenus',
            color: 'var(--chart-income)',
            amount: formatWholeEuros(income),
          },
          {
            label: 'Dépenses',
            color: 'var(--chart-expense)',
            amount: formatWholeEuros(expense),
          },
        ]}
      />
    </section>
  )
}

function RingArcs({
  spentShare,
  keptShare,
  tick,
}: {
  spentShare: number
  keptShare: number
  tick: number | null
}) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="size-full">
      <g transform="rotate(-90 50 50)" fill="none" strokeWidth="9">
        <circle cx="50" cy="50" r={R} className="stroke-muted" />
        {spentShare > 0 && (
          <circle
            cx="50"
            cy="50"
            r={R}
            className="stroke-chart-expense"
            strokeDasharray={`${Math.max(C * spentShare - GAP, 0.5)} ${C}`}
          />
        )}
        {keptShare > 0 && (
          <circle
            cx="50"
            cy="50"
            r={R}
            className="stroke-chart-income"
            strokeDasharray={`${Math.max(C * keptShare - GAP, 0.5)} ${C}`}
            strokeDashoffset={-C * (1 - keptShare)}
          />
        )}
      </g>
      {tick !== null && (
        <line
          x1={point(tick, R - 7).x}
          y1={point(tick, R - 7).y}
          x2={point(tick, R + 7).x}
          y2={point(tick, R + 7).y}
          strokeWidth="1.2"
          strokeDasharray="2 1.5"
          className="stroke-foreground"
        />
      )}
    </svg>
  )
}

function RingCentre({
  saved,
  target,
}: {
  saved: number
  target: number | null
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
      <span className="text-muted-foreground text-sm">
        {saved >= 0 ? 'Épargné' : 'Dépensé en plus'}
      </span>
      <span
        className={cn(
          'font-figure text-[2.1rem] leading-none whitespace-nowrap',
          saved >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
        )}
      >
        {`${saved > 0 ? '+' : ''}${formatWholeEuros(saved)}`}
      </span>
      {target !== null && (
        <span
          className={cn(
            'mt-1 text-xs whitespace-nowrap',
            saved >= target
              ? 'text-chart-delta-good font-semibold'
              : 'text-muted-foreground',
          )}
        >
          objectif {formatWholeEuros(target)}
        </span>
      )}
    </div>
  )
}
