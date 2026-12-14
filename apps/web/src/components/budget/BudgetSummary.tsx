import { AnswerFigure, cn, ProgressMeter } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type {
  BudgetMonthDto,
  MonthPeriodDto,
  SharedBudgetMonthDto,
} from '#/api/types.gen'
import { MemberPair } from '#/components/shared-budget'
import { PeriodPill } from '#/components/month'
import { formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount } from './amount'

/** Share of a target from which a budget is flagged (same rule as the API). */
export const WARNING_THRESHOLD = 0.8

/**
 * Budget's big figure (#434, the owner's « A. Le chiffre réponse »): what
 * is left to spend this month (or the overrun), the budget's own share
 * against its targets (what envelopes paid is theirs, #430), and how far
 * the figures go. The lines over their target show in the list, not here
 * (owner, 2026-12-11: too much at the top). What lies outside the budget is
 * the « Hors budget » card's; what was spent per category, Mouvements'.
 */
export function BudgetSummary({
  data,
  period,
  shared = [],
  onOpenShared,
}: {
  data: BudgetMonthDto
  /** How far the month's figures go: a chip under the meter. */
  period?: MonthPeriodDto
  /**
   * The month of each shared budget with lines (#562, « A · Section »):
   * counted in the big figure, « dont … avec … » under it.
   */
  shared?: readonly SharedBudgetMonthDto[]
  onOpenShared?: (budgetId: string) => void
}) {
  // A category of the user's that fills a shared line counts there, never
  // in their own budget too (#562, the owner's « A · Par catégorie »).
  const mapped = new Set(
    shared.flatMap((s) => s.lines.flatMap((l) => l.categoryIds)),
  )
  const moved = data.items.filter((item) => mapped.has(item.categoryId))
  const less = (pick: (item: BudgetMonthDto['items'][number]) => number) =>
    moved.reduce((total, item) => total + pick(item), 0)
  const own = {
    targetCents: data.totals.targetCents - less((i) => i.targetCents),
    spentCents: data.totals.spentCents - less((i) => i.spentCents),
    envelopePaidCents:
      data.totals.envelopePaidCents - less((i) => i.envelopePaidCents),
    remainingCents: data.totals.remainingCents - less((i) => i.remainingCents),
  }
  const sum = (pick: (s: SharedBudgetMonthDto) => number) =>
    shared.reduce((total, s) => total + pick(s), 0)
  const totals = {
    remainingCents: own.remainingCents + sum((s) => s.totals.remainingCents),
    // The envelopes' part is theirs (#430): the budget's own share.
    spentCents:
      own.spentCents - own.envelopePaidCents + sum((s) => s.totals.spentCents),
    targetCents: own.targetCents + sum((s) => s.totals.targetCents),
  }
  const over = totals.remainingCents < 0
  return (
    <AnswerFigure
      data-slot="budget-answer"
      label={over ? 'Dépassement' : 'Reste à dépenser'}
      value={formatWholeEuros(Math.abs(totals.remainingCents))}
      tone={over ? 'bad' : 'neutral'}
      pill={<PeriodPill period={period} className="md:hidden" />}
    >
      {/* One bar and one line under the figure (owner, 2026-12-13: too
          much under it): what was paid out of the budget, in whole euros. */}
      <div className="space-y-1.5">
        <ProgressMeter
          label="Total"
          value={totals.spentCents}
          target={totals.targetCents}
          valueFormatter={formatBudgetAmount}
          warningThreshold={WARNING_THRESHOLD}
          hideStatus
          hideHeader
        />
        <p className="text-muted-foreground text-sm whitespace-nowrap">
          payé{' '}
          <b className="text-foreground font-semibold tabular-nums">
            {formatWholeEuros(totals.spentCents)}
          </b>{' '}
          sur {formatWholeEuros(totals.targetCents)}
        </p>
      </div>
      {shared.map((s) => {
        const me = s.members.find((m) => m.member === 'me')
        const left = s.totals.remainingCents
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpenShared?.(s.id)}
            className="focus-visible:ring-ring/50 inline-flex min-h-11 max-w-full items-center gap-2 rounded-[1.25rem] py-1 text-sm outline-none focus-visible:ring-[3px]"
          >
            <MemberPair me={me?.name ?? '·'} partner={s.partnerName} />
            <span className="min-w-0 text-left">
              dont{' '}
              <b
                className={cn(
                  'tabular-nums',
                  left < 0 && 'text-chart-delta-bad',
                )}
              >
                {left < 0 ? '−' : ''}
                {formatWholeEuros(Math.abs(left))}
              </b>{' '}
              avec {s.partnerName}
            </span>
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground size-4 shrink-0"
            />
          </button>
        )
      })}
    </AnswerFigure>
  )
}
