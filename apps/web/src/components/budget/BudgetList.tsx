import { Button, CategoryIcon, cn, ProgressMeter } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { PencilIcon, PlusIcon } from 'lucide-react'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount } from './amount'
import { ROUTES } from '#/lib/routes'
import { WARNING_THRESHOLD } from './BudgetSummary'
import { FixedChargeList } from './FixedChargeList'

interface BudgetListProps {
  month: string
  /** Budgeted categories, highest share used first (API order). */
  items: readonly BudgetLineDto[]
  /**
   * The subscriptions and fixed charges of each category (#999); empty
   * while loading or with the Abonnements module off.
   */
  fixed?: ReadonlyMap<string, BudgetCategoryFixedChargesDto>
  /** Adds an expense in the line's category (its « + »). */
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
}

/**
 * One meter per budgeted category. Tapping a row opens its expenses of the
 * month on the transactions page (same filters as the spent amount); the
 * « + » adds an expense in it, the pencil edits the target.
 */
export function BudgetList({
  month,
  items,
  fixed,
  ...actions
}: BudgetListProps) {
  return (
    <ul className="space-y-2" aria-label="Budgets par catégorie">
      {items.map((item) => (
        <BudgetLineRow
          key={item.categoryId}
          month={month}
          item={item}
          fixed={fixed?.get(item.categoryId)}
          {...actions}
        />
      ))}
    </ul>
  )
}

/** The short line under a meter: tracked, prepaid, one-offs, note. */
function lineNotes(item: BudgetLineDto): string[] {
  // Prepaid subscription payments (#314) are left out of averages like
  // one-offs, but named apart: why the month is over.
  const prepaid = item.prepaid.map(
    (p) =>
      `dont ${formatCents(p.amountCents)} prépayés pour ${p.termMonths} mois`,
  )
  const oneOffs =
    item.spentCents -
    item.spentExcludingOneOffsCents -
    item.prepaid.reduce((sum, p) => sum + p.amountCents, 0)
  return [
    item.tracked && 'Suivi pendant le mois',
    ...prepaid,
    oneOffs !== 0 && `dont exceptionnel ${formatCents(oneOffs)}`,
    item.note,
  ].filter((note): note is string => Boolean(note))
}

/**
 * « 22 € » left, or « +45 € dépassés » once over (#959: amber, no red);
 * « restants » went (the owner, 2026-12-12: the bar says it).
 */
function LeftToSpend({ item }: { item: BudgetLineDto }) {
  const over = item.remainingCents < 0
  return (
    <span
      className={cn(
        'shrink-0 text-sm tabular-nums',
        over && 'text-chart-warning',
      )}
    >
      <b className="font-semibold">
        {over ? '+' : ''}
        {/* Whole euros keep the name readable; under 1 € stays exact. */}
        {Math.abs(item.remainingCents) < 100
          ? formatBudgetAmount(Math.abs(item.remainingCents))
          : formatWholeEuros(Math.abs(item.remainingCents))}
      </b>
      {over ? (
        <span className="text-xs"> dépassés</span>
      ) : (
        <span className="sr-only"> restants</span>
      )}
    </span>
  )
}

/**
 * One budget card (#999, the owner's « A · Liste dans la carte »): the
 * category and its « + », the bar (subscriptions to come hatched) with
 * what is left and the pencil beside it, then its subscriptions, one row each. The other facts
 * (envelopes, one-offs, note) share one short line under them.
 */
function BudgetLineRow({
  month,
  item,
  fixed,
  onAdd,
  onEdit,
}: {
  month: string
  item: BudgetLineDto
  fixed: BudgetCategoryFixedChargesDto | undefined
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
}) {
  const notes = [
    ...item.envelopes.map(
      (paid) => `+ ${formatWholeEuros(paid.paidCents)} par ${paid.name}`,
    ),
    ...lineNotes(item),
  ]
  return (
    <li
      data-status={item.status}
      className="bg-card rounded-card hover:bg-muted/50 has-[a:focus-visible]:ring-ring/50 relative space-y-2.5 p-3.5 shadow-[var(--glass-edge),var(--glass-shadow-md)] has-[a:focus-visible]:ring-[3px]"
    >
      {/* The whole card opens the category's operations; the « + » (by the
          name) and the pencil (by what is left, the target's end) sit above
          that link (the owner, 2026-12-12). */}
      <Link
        to={ROUTES.transactions}
        search={{ month, category: item.categoryId, kind: 'expense' }}
        aria-label={`Opérations ${item.name}`}
        className="rounded-card absolute inset-0 outline-none"
      />
      <span className="pointer-events-none flex items-center gap-2.5">
        <CategoryIcon icon={item.icon} color={item.color} />
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        <Button
          variant="primary"
          outline
          iconOnly
          size="sm"
          className="pointer-events-auto relative -my-1 -mr-1.5 shrink-0"
          aria-label={`Ajouter une dépense ${item.name}`}
          onClick={() => onAdd(item)}
        >
          <PlusIcon />
        </Button>
      </span>
      <span className="pointer-events-none flex items-center gap-3">
        <ProgressMeter
          className="min-w-0 flex-1"
          hideHeader
          hideStatus
          label={item.name}
          // What the month's budget paid itself: what envelopes paid adds
          // to the target (#430, ADR 0008 §5).
          value={item.spentCents - item.envelopePaidCents}
          target={item.targetCents}
          // Subscriptions not charged yet, hatched (#999).
          coming={fixed?.toComeCents}
          valueFormatter={formatBudgetAmount}
          warningThreshold={WARNING_THRESHOLD}
        />
        <LeftToSpend item={item} />
        <Button
          variant="primary"
          outline
          iconOnly
          size="sm"
          className="pointer-events-auto relative -my-1 -mr-1.5 shrink-0"
          aria-label={`Modifier le budget ${item.name}`}
          onClick={() => onEdit(item)}
        >
          <PencilIcon />
        </Button>
      </span>
      <FixedChargeList
        className="pointer-events-none"
        charges={fixed?.charges ?? []}
        color={item.color}
      />
      {notes.length > 0 && (
        <span
          className={cn(
            'text-muted-foreground pointer-events-none block text-xs',
            // A prepaid line is the explanation: never cut it.
            item.prepaid.length > 0 ? 'break-normal' : 'truncate',
          )}
        >
          {notes.join(' · ')}
        </span>
      )}
    </li>
  )
}
