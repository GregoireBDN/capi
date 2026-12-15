import { AnswerFigure, cn } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type {
  BudgetMonthDto,
  MonthPeriodDto,
  SharedBudgetMonthDto,
} from '#/api/types.gen'
import { MemberPair } from '#/components/shared-budget'
import { PeriodLabelNote } from '#/components/month'
import { formatWholeEuros } from '#/lib/money'
import { BudgetTalkBar } from './BudgetTalkBar'

export { WARNING_THRESHOLD } from './amount'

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
  /** How far the month's figures go: a few words beside the label. */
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
      label={
        <>
          {over ? 'Dépassement' : 'Reste à dépenser'}
          <PeriodLabelNote period={period} />
        </>
      }
      value={formatWholeEuros(Math.abs(totals.remainingCents))}
      tone={over ? 'bad' : 'neutral'}
    >
      {/* One bar that says it all (the owner's « A · Barre parlante »,
          2026-12-15, like the dashboard's « Le mois »): what was paid out
          of the budget written in its fill, the target at its end. */}
      <BudgetTalkBar
        spentCents={totals.spentCents}
        targetCents={totals.targetCents}
      />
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
