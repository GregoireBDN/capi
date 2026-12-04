import { AnswerFigure, cn, ProgressMeter } from '@capi/ui'
import { ChevronRightIcon, TargetIcon } from 'lucide-react'
import type { BudgetMonthDto, SharedBudgetMonthDto } from '#/api/types.gen'
import { MemberPair } from '#/components/shared-budget/DuoBar'
import { formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount } from './amount'

/** Share of a target from which a budget is flagged (same rule as the API). */
export const WARNING_THRESHOLD = 0.8

function Count({
  count,
  label,
  tone,
}: {
  count: number
  label: string
  tone: 'bad' | 'warning'
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium',
        tone === 'bad'
          ? 'text-chart-delta-bad bg-[color-mix(in_srgb,var(--chart-delta-bad)_14%,transparent)]'
          : 'text-warning-foreground dark:text-warning bg-[color-mix(in_srgb,var(--warning)_22%,transparent)]',
      )}
    >
      <b className="tabular-nums">{count}</b> {label}
    </span>
  )
}

/**
 * Budget's big figure (#434, the owner's « A. Le chiffre réponse »): what
 * is left to spend this month (or the overrun), the budget's own share
 * against its targets (what envelopes paid is theirs, #430), and how many
 * lines are over or near their target. What lies outside the budget is
 * the « Hors budget » card's; what was spent per category, Mouvements'.
 */
export function BudgetSummary({
  data,
  shared = [],
  onOpenShared,
}: {
  data: BudgetMonthDto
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
    overCount:
      data.totals.overCount - moved.filter((i) => i.status === 'over').length,
    warningCount:
      data.totals.warningCount -
      moved.filter((i) => i.status === 'warning').length,
  }
  const sum = (pick: (s: SharedBudgetMonthDto) => number) =>
    shared.reduce((total, s) => total + pick(s), 0)
  const totals = {
    remainingCents: own.remainingCents + sum((s) => s.totals.remainingCents),
    // The envelopes' part is theirs (#430): the budget's own share.
    spentCents:
      own.spentCents - own.envelopePaidCents + sum((s) => s.totals.spentCents),
    targetCents: own.targetCents + sum((s) => s.totals.targetCents),
    overCount: own.overCount + sum((s) => s.totals.overCount),
    warningCount: own.warningCount + sum((s) => s.totals.warningCount),
  }
  const over = totals.remainingCents < 0
  const near =
    !over && totals.spentCents >= totals.targetCents * WARNING_THRESHOLD
  return (
    <AnswerFigure
      data-slot="budget-answer"
      icon={<TargetIcon />}
      label={over ? 'Dépassement' : 'Reste à dépenser'}
      value={formatWholeEuros(Math.abs(totals.remainingCents))}
      tone={over ? 'bad' : near ? 'warning' : 'good'}
    >
      <ProgressMeter
        label="Total"
        value={totals.spentCents}
        target={totals.targetCents}
        valueFormatter={formatBudgetAmount}
        warningThreshold={WARNING_THRESHOLD}
        hideStatus
      />
      {shared.map((s) => {
        const me = s.members.find((m) => m.member === 'me')
        const left = s.totals.remainingCents
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpenShared?.(s.id)}
            className="glass-card focus-visible:ring-ring/50 inline-flex min-h-11 max-w-full items-center gap-2 self-start rounded-full py-1.5 pr-2 pl-2.5 text-sm outline-none focus-visible:ring-[3px]"
          >
            <MemberPair me={me?.name ?? '·'} partner={s.partnerName} />
            <span className="min-w-0 truncate">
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
      {(totals.overCount > 0 || totals.warningCount > 0) && (
        <div className="flex flex-wrap gap-2">
          {totals.overCount > 0 && (
            <Count
              count={totals.overCount}
              label={totals.overCount > 1 ? 'dépassés' : 'dépassé'}
              tone="bad"
            />
          )}
          {totals.warningCount > 0 && (
            <Count
              count={totals.warningCount}
              label="à surveiller"
              tone="warning"
            />
          )}
        </div>
      )}
    </AnswerFigure>
  )
}
