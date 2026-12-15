import { CategoryIcon } from '@capi/ui'
import { CheckIcon, Clock3Icon, LockIcon } from 'lucide-react'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { OverPill } from '#/components/vivid-row'
import { formatWholeEuros } from '#/lib/money'
import { SectionTitle } from './SectionTitle'

/**
 * A budget is fixed when its subscriptions and fixed charges make at least
 * half of its target (rent, energy, phone, subscriptions): the month holds
 * no surprise there, so it leaves the top of the page (the owner's « A ·
 * Fixes à part », 2026-12-15).
 */
export function isFixedLine(
  item: BudgetLineDto,
  fixed: BudgetCategoryFixedChargesDto | undefined,
): boolean {
  return (
    fixed !== undefined &&
    item.targetCents > 0 &&
    fixed.charges.length > 0 &&
    fixed.fixedCents * 2 >= item.targetCents
  )
}

/**
 * « Fixes »: the fixed budgets in one compact white block under the others,
 * a row each: icon, name, ✓ once every charge is booked or what is still to
 * come, the target. Over its target, the amber pill. A row opens the same
 * actions as the other budgets.
 */
export function FixedLines({
  items,
  fixed,
  onOpen,
  spaced,
}: {
  items: readonly BudgetLineDto[]
  fixed?: ReadonlyMap<string, BudgetCategoryFixedChargesDto>
  onOpen: (item: BudgetLineDto) => void
  /** Under other budgets: the title keeps its distance from them. */
  spaced: boolean
}) {
  const total = items.reduce((sum, item) => sum + item.targetCents, 0)
  return (
    <div className={spaced ? 'space-y-3 pt-4' : 'space-y-3'}>
      <SectionTitle
        level={3}
        title="Fixes"
        end={
          <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
            <LockIcon aria-hidden className="size-3.5" />
            {formatWholeEuros(total)}
          </span>
        }
      />
      <ul
        aria-label="Budgets fixes"
        className="glass-card overflow-hidden rounded-2xl py-1"
      >
        {items.map((item) => (
          <FixedRow
            key={item.categoryId}
            item={item}
            toComeCents={fixed?.get(item.categoryId)?.toComeCents ?? 0}
            onOpen={() => onOpen(item)}
          />
        ))}
      </ul>
    </div>
  )
}

function FixedRow({
  item,
  toComeCents,
  onOpen,
}: {
  item: BudgetLineDto
  toComeCents: number
  onOpen: () => void
}) {
  const over = item.remainingCents < 0
  return (
    <li data-status={item.status}>
      <button
        type="button"
        aria-label={`${item.name}, actions`}
        onClick={onOpen}
        className="hover:bg-muted/40 focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <CategoryIcon icon={item.icon} color={item.color} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {item.name}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap tabular-nums">
          {over ? (
            <OverPill amount={formatWholeEuros(-item.remainingCents)} />
          ) : toComeCents > 0 ? (
            <span className="text-muted-foreground inline-flex items-center gap-0.5 text-xs max-[360px]:sr-only">
              <Clock3Icon aria-hidden className="size-3.5" />
              {formatWholeEuros(toComeCents)}
              <span className="sr-only"> à venir</span>
            </span>
          ) : (
            <CheckIcon
              role="img"
              aria-label="tout est passé"
              className="text-chart-delta-good size-4"
            />
          )}
          <b className="font-bold">{formatWholeEuros(item.targetCents)}</b>
        </span>
      </button>
    </li>
  )
}
