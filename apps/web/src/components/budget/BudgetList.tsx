import { CategoryIcon, cn } from '@capi/ui'
import { useState } from 'react'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount, WARNING_THRESHOLD } from './amount'
import { BudgetLineSheet } from './BudgetLineSheet'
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
 * One block per budgeted category (`BudgetLineRow`). Tapping a row opens
 * its actions in a sheet: add an expense in it, change its target, see its
 * operations of the month (same filters as the spent amount).
 */
export function BudgetList({
  month,
  items,
  fixed,
  onAdd,
  onEdit,
}: BudgetListProps) {
  const [opened, setOpened] = useState<BudgetLineDto | null>(null)
  return (
    <>
      <ul className="space-y-3" aria-label="Budgets par catégorie">
        {items.map((item) => (
          <BudgetLineRow
            key={item.categoryId}
            item={item}
            fixed={fixed?.get(item.categoryId)}
            onOpen={setOpened}
          />
        ))}
      </ul>
      <BudgetLineSheet
        month={month}
        item={opened}
        onOpenChange={(open) => {
          if (!open) setOpened(null)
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
 * « restants » alone); « +45 € » once over (#959: amber, no red, the word
 * for screen readers only, 2026-12-15).
 */
function LeftToSpend({ item }: { item: BudgetLineDto }) {
  const over = item.remainingCents < 0
  return (
    <span
      className={cn(
        'shrink-0 text-sm whitespace-nowrap tabular-nums',
        // Dark amber ink on the amber fill (#959: no red).
        over && 'text-amber-800 dark:text-amber-200',
      )}
    >
      <b className="font-bold">
        {over ? '+' : ''}
        {shortAmount(item.remainingCents)}
      </b>
      {over ? (
        <span className="sr-only"> dépassés</span>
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

/** Colour of a category without one. */
const NO_COLOR = 'var(--primary)'

/**
 * One budget as a block of its own (the owner's « B · Rangées +
 * abonnements » then « B2 · Tiroir sous la rangée », 2026-12-15, like the
 * dashboard's « Budgets suivis »): a white card whose top row fills from
 * the left with its category's colour (`vivid-fill`) as far as what is
 * left (amber from 80 %, full once over), the icon on a white disc, the
 * name and « reste / cible » on it; under it, in the same card, its
 * subscriptions one row each and one short line of notes. The row opens
 * the line's actions (`BudgetLineSheet`): no buttons on the card.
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
  // What the month's budget paid itself: what envelopes paid adds to the
  // target (#430, ADR 0008 §5).
  const spent = item.spentCents - item.envelopePaidCents
  const over = item.remainingCents < 0
  const left =
    item.targetCents > 0
      ? Math.max(item.remainingCents, 0) / item.targetCents
      : 0
  const ratio = item.targetCents > 0 ? spent / item.targetCents : 0
  const fill = over
    ? 'var(--chart-over)'
    : ratio >= WARNING_THRESHOLD
      ? 'var(--chart-warning)'
      : (item.color ?? NO_COLOR)
  const charges = fixed?.charges ?? []
  return (
    <li
      data-status={item.status}
      className="glass-card min-w-0 overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        aria-label={`${item.name}, actions`}
        onClick={() => onOpen(item)}
        className="focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl py-3 pr-3.5 pl-2 text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-inset active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <span
          role="meter"
          aria-label={item.name}
          aria-valuemin={0}
          aria-valuemax={item.targetCents}
          aria-valuenow={Math.max(spent, 0)}
          aria-valuetext={`${formatBudgetAmount(spent)} sur ${formatBudgetAmount(item.targetCents)}${fixed && fixed.toComeCents > 0 ? `, dont ${formatBudgetAmount(fixed.toComeCents)} à venir` : ''}`}
          className="absolute inset-0 -z-10 overflow-hidden rounded-2xl"
        >
          <span
            className="vivid-fill absolute inset-y-0 left-0 block rounded-2xl transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              // At least the icon's width, so a nearly spent budget still
              // shows a round end.
              width: `max(${(over ? 1 : left) * 100}%, 2.6rem)`,
              ['--fill' as string]: fill,
            }}
          />
        </span>
        {/* On the tint, the icon sits on a white disc of its own. */}
        <span className="bg-card grid size-[32px] shrink-0 place-items-center rounded-full">
          <CategoryIcon
            icon={item.icon}
            color={item.color}
            className="size-[32px] rounded-full [&_svg]:size-[16px]"
          />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {item.name}
        </span>
        <LeftToSpend item={item} />
      </button>
      {(charges.length > 0 || notes.length > 0) && (
        <div className="space-y-1.5 px-4 pt-1.5 pb-3">
          <FixedChargeList charges={charges} color={item.color} />
          {notes.length > 0 && (
            <span
              className={cn(
                'text-muted-foreground block text-xs',
                // A prepaid line is the explanation: never cut it.
                item.prepaid.length > 0 ? 'break-normal' : 'truncate',
              )}
            >
              {notes.join(' · ')}
            </span>
          )}
        </div>
      )}
    </li>
  )
}
