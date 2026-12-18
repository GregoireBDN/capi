import { LockIcon } from 'lucide-react'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { PeriodPill } from '#/components/month'
import { GapBars } from '#/components/shared'

/**
 * The month's answer (owner's « A · L'écart », 2026-12-18): money in and
 * money out as two bars on one scale; what the shorter bar misses is the
 * month's result, a block at its end with a piggy bank (owner, 14:04):
 * blue after the expenses when money was saved, red after the income when
 * more went out than came in (taken from savings). No big figure. Read from the report, so a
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
      <GapBars incomeCents={income} expenseCents={expense} />
    </section>
  )
}
