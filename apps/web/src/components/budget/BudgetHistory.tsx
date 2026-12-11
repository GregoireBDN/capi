import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CategoryIcon,
  cn,
  formatMonthLong,
  formatMonthShort,
} from '@capi/ui'
import type { CSSProperties, ReactNode } from 'react'
import type { BudgetHistoryDto, BudgetStatus } from '#/api/types.gen'
import { formatCents } from '#/lib/money'

/** One cell of the history: a category's or the total's month. */
interface Cell {
  month: string
  spentCents: number
  targetCents: number | null
  status: BudgetStatus | null
}

/** "juillet 2026 : 420 € sur 450 €, dépassé" for a bar's accessible name. */
function describe(cell: Cell): string {
  const target =
    cell.targetCents === null
      ? ', sans budget'
      : ` sur ${formatCents(cell.targetCents)}`
  const over = cell.status === 'over' ? ', dépassé' : ''
  return `${formatMonthLong(cell.month)} : ${formatCents(cell.spentCents)}${target}${over}`
}

/** A dot's size and the grid's columns (bigger from 672px of card). */
const DOT = 'size-[22px] @[672px]:size-8'
const columns = (count: number) => `minmax(0, 1fr) repeat(${count}, auto)`

/**
 * One month's dot (the owner's « C · Pastilles », 2026-12-11: « plus
 * lisible »): a pale disc of the category's colour, filled from its centre
 * as far as the target is used; full amber with a « ! » once over (#959:
 * no red). No target: the pale disc alone.
 */
function MonthDot({ cell, color }: { cell: Cell; color: string }) {
  const over = cell.status === 'over'
  const share =
    cell.targetCents === null || cell.targetCents <= 0
      ? 0
      : Math.min(cell.spentCents / cell.targetCents, 1)
  return (
    <span
      role="img"
      aria-label={describe(cell)}
      title={describe(cell)}
      data-status={cell.status ?? 'none'}
      className={cn(
        'grid place-items-center rounded-full',
        DOT,
        over
          ? 'bg-chart-over text-xs leading-none font-bold text-white'
          : 'bg-[color-mix(in_oklab,var(--dot)_16%,var(--card))]',
      )}
      style={{ '--dot': color } as CSSProperties}
    >
      {over ? (
        <span aria-hidden>!</span>
      ) : (
        share > 0 && (
          <span
            aria-hidden
            className="rounded-full bg-[color-mix(in_oklab,var(--dot)_75%,var(--card))]"
            style={{
              width: `${Math.max(share, 0.3) * 100}%`,
              height: `${Math.max(share, 0.3) * 100}%`,
            }}
          />
        )
      )}
    </span>
  )
}

/** A row of the grid: its name, then a dot per month. */
function DotRow({
  name,
  cells,
  color,
}: {
  name: ReactNode
  cells: readonly Cell[]
  color: string
}) {
  return (
    <li
      className="grid items-center gap-x-[5px] @[672px]:gap-x-3"
      style={{ gridTemplateColumns: columns(cells.length) }}
    >
      <span className="flex min-w-0 items-center gap-2">{name}</span>
      {cells.map((cell) => (
        <MonthDot key={cell.month} cell={cell} color={color} />
      ))}
    </li>
  )
}

/**
 * « Réel vs cible »: each category's last months as a row of dots (the
 * owner's « C · Pastilles », 2026-12-11, for the phone: the old table was
 * cut), amber where it went over; the amounts are each dot's name. The
 * total closes the list.
 */
export function BudgetHistory({ history }: { history: BudgetHistoryDto }) {
  if (history.categories.length === 0) return null
  const last = history.months.length - 1
  const totals: Cell[] = history.totals.map((total) => ({
    ...total,
    targetCents: total.targetCents === 0 ? null : total.targetCents,
  }))
  return (
    <Card size="sm" role="region" aria-label="Réel vs cible">
      <CardHeader>
        <CardTitle>Réel vs cible</CardTitle>
      </CardHeader>
      <CardContent className="@container space-y-3.5">
        <div
          aria-hidden
          className="text-muted-foreground grid gap-x-[5px] text-center text-xs @[672px]:gap-x-3"
          style={{ gridTemplateColumns: columns(history.months.length) }}
        >
          <span />
          {history.months.map((month, i) => {
            const short = formatMonthShort(month)
            return (
              <span
                key={month}
                className={cn(
                  DOT,
                  'h-auto',
                  i === last && 'text-foreground font-semibold',
                )}
              >
                <span className="@[672px]:hidden">
                  {short.charAt(0).toUpperCase()}
                </span>
                <span className="hidden @[672px]:inline">{short}</span>
              </span>
            )
          })}
        </div>
        <ul className="space-y-3.5" aria-label="Catégories">
          {history.categories.map((category) => (
            <DotRow
              key={category.categoryId}
              name={
                <>
                  <CategoryIcon
                    icon={category.icon}
                    color={category.color}
                    className="@max-[300px]:hidden"
                  />
                  <span className="min-w-0 truncate">{category.name}</span>
                </>
              }
              cells={category.months}
              color={category.color ?? 'var(--chart-other)'}
            />
          ))}
          <DotRow
            name={
              <span className="pl-9 font-semibold whitespace-nowrap @max-[300px]:pl-0">
                Total
              </span>
            }
            cells={totals}
            color="var(--primary)"
          />
        </ul>
      </CardContent>
    </Card>
  )
}
