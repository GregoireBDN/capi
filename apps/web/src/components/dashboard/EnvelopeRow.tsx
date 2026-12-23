import { CategoryIcon, cn, Meter } from '@capi/ui'
import { maskAmount } from '@capi/ui/lib/discreet'
import type { EnvelopeDto } from '#/api/types.gen'
import { formatBudgetAmount } from '#/components/budget'
import { LeftAmount, OverPill } from '#/components/vivid-row'
import { formatWholeEuros } from '#/lib/money'

/** What a row shows of a budget: all the phone keeps of it offline (#1295). */
type EnvelopeLine = Pick<
  EnvelopeDto,
  | 'categoryId'
  | 'name'
  | 'color'
  | 'icon'
  | 'targetCents'
  | 'spentCents'
  | 'remainingCents'
  | 'paceCents'
  | 'aheadOfPace'
>

/** Where a budget's landmark stands: 80 % spent (#1090). */
const SPENT_MARK = 0.8

/**
 * One tracked budget as a card of its own, one a row (owner, 2026-12-05,
 * « C · Remplie »; « B · Teinte vive » since 2026-12-14: the pale tint melted
 * into the grey page): a white card filled from the left with a franker tint
 * of its category's colour (`vivid-fill`) as far as what's left (full and
 * amber once over), a small tick at its foot where 80 % is spent (#1090);
 * on it the category icon on a white disc, the name on one line, what's
 * left (« reste » for screen readers only, #1090; the amber « ↑ 12 € »
 * pill once over; in the warning tone when ahead of the pace). The whole row is the button that notes an
 * expense in it (owner's « Appuyer = ajouter », #495): no « + » since
 * 2026-12-14 (« D · Sans +, ligne animée »), the row sinks a little under
 * the finger and its fill glides to its new level after an expense.
 */
export function EnvelopeRow({
  item,
  live,
  onAdd,
}: {
  item: EnvelopeLine
  /** The month runs: the pace is today's. */
  live: boolean
  onAdd: () => void
}) {
  const over = item.remainingCents < 0
  const left =
    item.targetCents > 0
      ? Math.max(item.remainingCents, 0) / item.targetCents
      : 0
  const ahead = !over && item.aheadOfPace
  // Amber only once over, never before (the owner, 2026-12-15).
  const barColor = over ? 'var(--chart-over)' : (item.color ?? 'var(--primary)')
  return (
    <li data-ahead={item.aheadOfPace || undefined} className="min-w-0">
      <button
        type="button"
        aria-label={`Ajouter une dépense ${item.name}`}
        onClick={onAdd}
        className="card-surface focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2 rounded-2xl py-3 pr-3.5 pl-2 text-left outline-none focus-visible:ring-[3px] transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <Meter
          variant="backdrop"
          label={item.name}
          valueText={`${formatBudgetAmount(item.spentCents)} sur ${formatBudgetAmount(item.targetCents)}, ${over ? `dépassé de ${formatBudgetAmount(-item.remainingCents)}` : `reste ${formatBudgetAmount(item.remainingCents)}`}${live ? `, rythme du mois : ${formatBudgetAmount(item.paceCents)}` : ''}${ahead ? ', en avance sur le rythme' : ''}`}
          // The fill is what is left; screen readers hear what was spent.
          value={over ? 1 : left}
          max={1}
          aria-valuemax={item.targetCents}
          aria-valuenow={item.spentCents}
          color={barColor}
          // A tick where 80 % is spent: the fill is what is left (#1090).
          mark={over ? undefined : 1 - SPENT_MARK}
        />
        {/* On the tint, the icon sits on a white disc of its own. */}
        <span className="bg-card relative grid size-[32px] shrink-0 place-items-center rounded-full">
          <CategoryIcon
            icon={item.icon}
            color={item.color}
            className="size-[32px] rounded-full [&_svg]:size-[16px]"
          />
        </span>
        <span className="relative block min-w-0 flex-1">
          <span className="flex w-full items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-semibold">
              {item.name}
            </span>
            <span
              className={cn(
                'relative shrink-0 font-bold whitespace-nowrap tabular-nums',
                ahead && 'text-amber-700 dark:text-amber-300',
              )}
            >
              {/* « reste » for screen readers only (#1090); over, the
                  amber pill of Budget. */}
              {over ? (
                <OverPill
                  amount={maskAmount(formatWholeEuros(-item.remainingCents))}
                />
              ) : (
                <LeftAmount>{formatWholeEuros(item.remainingCents)}</LeftAmount>
              )}
            </span>
          </span>
        </span>
      </button>
    </li>
  )
}
