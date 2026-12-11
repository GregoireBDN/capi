import { AnswerFigure, cn, ProgressMeter } from '@capi/ui'
import { CalendarClockIcon, ChevronRightIcon, TargetIcon } from 'lucide-react'
import type {
  BudgetMonthDto,
  MonthPeriodDto,
  SharedBudgetMonthDto,
} from '#/api/types.gen'
import { MemberPair } from '#/components/shared-budget/DuoBar'
import { currentMonth } from '#/lib/calendar'
import { formatWholeEuros } from '#/lib/money'
import { describePeriod, formatShortDay } from '#/lib/period'
import { formatBudgetAmount } from './amount'

/** Share of a target from which a budget is flagged (same rule as the API). */
export const WARNING_THRESHOLD = 0.8

/**
 * How far the month's figures go, as a small chip (« au 16 nov. ») in the
 * answer card: the page's sentence was too much (owner, 2026-12-11). The
 * full sentence stays its accessible name and tooltip. On a computer the
 * month bar already says it (`MonthNavigator`), so the chip is phone only.
 */
function PeriodChip({ period }: { period: MonthPeriodDto }) {
  const sentence = describePeriod(period, currentMonth())
  if (period.status === 'complete' || period.dataUntil === null || !sentence)
    return null
  return (
    <span
      data-slot="period-note"
      title={sentence}
      className="text-muted-foreground inline-flex w-fit items-center gap-1 rounded-full md:hidden bg-[color-mix(in_oklab,var(--primary)_8%,var(--card))] px-2.5 py-1 text-xs"
    >
      <CalendarClockIcon aria-hidden className="size-3.5 shrink-0" />
      <span aria-hidden>
        au {formatShortDay(period.dataUntil, period.month.slice(0, 4))}
      </span>
      <span className="sr-only">{sentence}</span>
    </span>
  )
}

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
            className="glass-card focus-visible:ring-ring/50 inline-flex min-h-11 max-w-full items-center gap-2 rounded-[1.25rem] py-1.5 pr-2 pl-2.5 text-sm outline-none focus-visible:ring-[3px]"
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
      {period && <PeriodChip period={period} />}
    </AnswerFigure>
  )
}
