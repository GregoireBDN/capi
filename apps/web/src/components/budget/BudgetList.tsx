import { cn } from '@capi/ui'
import { PinIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetHistoryCellDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { OverPill, VividBlock } from '#/components/vivid-row'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount } from './amount'
import { BudgetLineSheet } from './BudgetLineSheet'
import { FixedChargeList } from './FixedChargeList'
import { FixedLines, isFixedLine } from './FixedLines'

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
  /** The last months of each category, for its sheet. */
  history?: ReadonlyMap<string, readonly BudgetHistoryCellDto[]>
}

/**
 * One block per budgeted category (`BudgetLineRow`), the fixed ones apart
 * at the end (`FixedLines`, the owner's « A · Fixes à part », 2026-12-15). Tapping a row opens
 * its actions in a sheet: add an expense in it, change its target, see its
 * operations of the month (same filters as the spent amount).
 */
export function BudgetList({
  month,
  items,
  fixed,
  onAdd,
  onEdit,
  history,
}: BudgetListProps) {
  const [opened, setOpened] = useState<BudgetLineDto | null>(null)
  const isFixed = (item: BudgetLineDto) =>
    isFixedLine(item, fixed?.get(item.categoryId))
  const variable = items.filter((item) => !isFixed(item))
  const fixedLines = items.filter(isFixed)
  return (
    <>
      {variable.length > 0 && (
        <ul className="space-y-3" aria-label="Budgets par catégorie">
          {variable.map((item) => (
            <BudgetLineRow
              key={item.categoryId}
              item={item}
              fixed={fixed?.get(item.categoryId)}
              onOpen={setOpened}
            />
          ))}
        </ul>
      )}
      {fixedLines.length > 0 && (
        <FixedLines
          items={fixedLines}
          fixed={fixed}
          onOpen={setOpened}
          spaced={variable.length > 0}
        />
      )}
      <BudgetLineSheet
        month={month}
        item={opened}
        onOpenChange={(open) => {
          if (!open) setOpened(null)
        }}
        onAdd={onAdd}
        onEdit={onEdit}
        months={opened ? history?.get(opened.categoryId) : undefined}
      />
    </>
  )
}

/** The short line under a meter: prepaid, one-offs, note. */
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
 * « restants » alone). Once over, `OverPill` says it.
 */
function LeftToSpend({ item }: { item: BudgetLineDto }) {
  return (
    <>
      <b className="font-bold">{shortAmount(item.remainingCents)}</b>
      <span className="sr-only"> restants sur</span>
      <span className="text-muted-foreground text-xs max-[360px]:sr-only">
        <span aria-hidden> / </span>
        {shortAmount(item.targetCents)}
      </span>
    </>
  )
}

/**
 * One budget as a block of its own (`VividBlock`, the owner's « B2 · Tiroir
 * sous la rangée », 2026-12-15): filled with its category's colour as far
 * as what is left (never amber before it is over, 2026-12-15), white with an amber « ↑ 3 € » once over
 * (« A · Rangée vide, pastille »); its subscriptions and one short line of
 * notes under it. The row opens the line's actions (`BudgetLineSheet`).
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
  const paid =
    over || item.targetCents <= 0 ? 1 : Math.max(spent, 0) / item.targetCents
  const charges = fixed?.charges ?? []
  const toCome = fixed && fixed.toComeCents > 0 ? fixed.toComeCents : 0
  return (
    <VividBlock
      data-status={item.status}
      name={item.name}
      nameAside={
        item.tracked ? (
          <PinIcon
            role="img"
            aria-label="suivi pendant le mois"
            className="text-muted-foreground size-3.5 shrink-0"
          />
        ) : undefined
      }
      icon={item.icon}
      color={item.color}
      share={paid}
      fill={over ? 'var(--chart-over)' : undefined}
      end={
        over ? (
          <OverPill amount={shortAmount(item.remainingCents)} />
        ) : (
          <LeftToSpend item={item} />
        )
      }
      meter={{
        label: item.name,
        now: Math.max(spent, 0),
        max: item.targetCents,
        text: `${formatBudgetAmount(spent)} sur ${formatBudgetAmount(item.targetCents)}${toCome > 0 ? `, dont ${formatBudgetAmount(toCome)} à venir` : ''}`,
      }}
      onOpen={() => onOpen(item)}
      openLabel={`${item.name}, actions`}
    >
      {(charges.length > 0 || notes.length > 0) && (
        <>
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
        </>
      )}
    </VividBlock>
  )
}
