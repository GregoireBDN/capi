import { cn, formatWholeEuros } from '@capi/ui'
import { ArrowDownLeftIcon, ArrowUpRightIcon, LockIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { PeriodPill } from '#/components/month'

const BAR =
  'flex h-11 min-w-max items-center gap-1.5 rounded-xl px-3 font-bold text-white tabular-nums [&_svg]:size-4'

/**
 * The month's answer (owner's « A · L'écart », 2026-12-18): money in and
 * money out as two bars on one scale; what the shorter bar misses is the
 * month's result, written in a dashed box at its end (green when saved,
 * red when more went out). No big figure. Read from the report, so a
 * closed month shows its frozen figures.
 */
export function SavingsGap({
  report,
  closed,
  period,
}: {
  report: MonthReportDto
  closed: boolean
  /** How far the month goes: the pill above the bars (#1089). */
  period?: MonthPeriodDto
}) {
  const income = Math.max(report.flow.incomeCents, 0)
  const expense = Math.max(-report.flow.expenseCents, 0)
  const gap = income - expense
  return (
    <section aria-label="Le mois en bref" className="space-y-1.5">
      {(period || closed) && (
        <div className="flex items-center justify-between gap-2 pb-1.5">
          <PeriodPill period={period} className="md:hidden" />
          {closed && (
            <span className="bg-primary/10 text-primary ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
              <LockIcon aria-hidden className="size-[0.65rem]" />
              Clôturé
            </span>
          )}
        </div>
      )}
      <Row
        bar={
          <span className={cn(BAR, 'bg-chart-income')}>
            <ArrowDownLeftIcon aria-hidden />
            <span className="sr-only">Revenus </span>
            {formatWholeEuros(income)}
          </span>
        }
        size={income}
        gap={gap < 0 ? -gap : 0}
        good={false}
      />
      <Row
        bar={
          <span className={cn(BAR, 'bg-chart-expense')}>
            <ArrowUpRightIcon aria-hidden />
            <span className="sr-only">Dépenses </span>
            {formatWholeEuros(expense)}
          </span>
        }
        size={expense}
        gap={gap > 0 ? gap : 0}
        good
      />
      <p
        className={cn(
          'px-1 text-right text-sm',
          gap >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
        )}
      >
        {gap >= 0 ? 'Épargné' : 'Dépensé en plus'}
      </p>
    </section>
  )
}

/** A bar, then the dashed gap that brings it level with the other. */
function Row({
  bar,
  size,
  gap,
  good,
}: {
  bar: ReactNode
  size: number
  gap: number
  good: boolean
}) {
  return (
    <div className="flex gap-1">
      <div className="flex" style={{ flex: `${Math.max(size, 1)} 1 0` }}>
        <div className="flex w-full [&>span]:w-full">{bar}</div>
      </div>
      {gap > 0 && (
        <span
          className={cn(
            'flex h-11 min-w-max items-center justify-center rounded-xl border-2 border-dashed px-2 text-sm font-extrabold tabular-nums',
            good
              ? 'border-chart-income text-chart-delta-good'
              : 'border-chart-delta-bad text-chart-delta-bad',
          )}
          style={{ flex: `${gap} 1 0` }}
        >
          {good ? '+' : '−'}
          {formatWholeEuros(gap)}
        </span>
      )}
    </div>
  )
}
