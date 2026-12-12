import { CategoryIcon, cn, ProgressMeter } from '@capi/ui'
import { useState } from 'react'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount } from './amount'
import { BudgetLineSheet } from './BudgetLineSheet'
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
  /** Adds an expense in the line's category. */
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
}

/**
 * One meter per budgeted category. Tapping a card opens its choices
 * (`BudgetLineSheet`, the owner's « B · Toucher la carte », 2026-12-12):
 * add an expense in it, its operations of the month, edit its target.
 */
export function BudgetList({
  month,
  items,
  fixed,
  onAdd,
  onEdit,
}: BudgetListProps) {
  const [chosen, setChosen] = useState<BudgetLineDto | null>(null)
  return (
    <>
      <ul className="space-y-2" aria-label="Budgets par catégorie">
        {items.map((item) => (
          <BudgetLineRow
            key={item.categoryId}
            item={item}
            fixed={fixed?.get(item.categoryId)}
            onOpen={setChosen}
          />
        ))}
      </ul>
      <BudgetLineSheet
        month={month}
        line={chosen}
        onOpenChange={(open) => {
          if (!open) setChosen(null)
        }}
        onAdd={onAdd}
        onEdit={onEdit}
      />
    </>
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

/** Whole euros keep the name readable; under 1 € stays exact. */
function shortAmount(cents: number) {
  return Math.abs(cents) < 100
    ? formatBudgetAmount(Math.abs(cents))
    : formatWholeEuros(Math.abs(cents))
}

/**
 * « 22 € / 50 € », what is left on the target (the owner, 2026-12-12: not
 * « restants » alone); « +45 € dépassés » once over (#959: amber, no red).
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
        {shortAmount(item.remainingCents)}
      </b>
      {over ? (
        <span className="text-xs"> dépassés</span>
      ) : (
        <>
          <span className="sr-only"> restants sur</span>
          <span className="text-muted-foreground text-xs">
            <span aria-hidden> / </span>
            {shortAmount(item.targetCents)}
          </span>
        </>
      )}
    </span>
  )
}

/**
 * One budget card (#999, the owner's « A · Liste dans la carte »): the
 * category, the bar (subscriptions to come hatched) with what is left of
 * the target beside it, then its subscriptions, one row each. The other facts
 * (envelopes, one-offs, note) share one short line under them.
 */
function BudgetLineRow({
  item,
  fixed,
  onOpen,
}: {
  item: BudgetLineDto
  fixed: BudgetCategoryFixedChargesDto | undefined
  onOpen: (item: BudgetLineDto) => void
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
      className="bg-card rounded-card hover:bg-muted/50 has-[button:focus-visible]:ring-ring/50 relative space-y-2.5 p-3.5 shadow-[var(--glass-edge),var(--glass-shadow-md)] has-[button:focus-visible]:ring-[3px]"
    >
      {/* The whole card is one button: its choices in a sheet. */}
      <button
        type="button"
        onClick={() => onOpen(item)}
        aria-label={item.name}
        aria-haspopup="dialog"
        className="rounded-card absolute inset-0 cursor-pointer outline-none"
      />
      <span className="pointer-events-none flex items-center gap-2.5">
        <CategoryIcon icon={item.icon} color={item.color} />
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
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
