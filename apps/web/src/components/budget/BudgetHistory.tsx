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
import { SigmaIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { BudgetHistoryDto, BudgetStatus } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { formatBudgetAmount } from './amount'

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
const DOT = 'size-[26px] @[672px]:size-8'
const columns = (count: number) => `auto repeat(${count}, minmax(0, 1fr))`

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
          // Scaled from the dot's centre, so it never lands half a pixel off.
          <span
            aria-hidden
            className="col-start-1 row-start-1 size-full rounded-full bg-[color-mix(in_oklab,var(--dot)_75%,var(--card))]"
            style={{ transform: `scale(${Math.max(share, 0.3)})` }}
          />
        )
      )}
    </span>
  )
}

/** « 540 € / 450 € » for the page's month, amber when over. */
function MonthFigure({ cell }: { cell: Cell | undefined }) {
  if (!cell) return null
  return (
    <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
      <b
        className={cn(
          'font-semibold',
          cell.status === 'over' && 'text-chart-warning',
        )}
      >
        {formatBudgetAmount(cell.spentCents)}
      </b>
      {cell.targetCents !== null && (
        <span className="text-muted-foreground">
          {' '}
          / {formatBudgetAmount(cell.targetCents)}
        </span>
      )}
    </span>
  )
}

/**
 * A row: the category's icon, then a dot per month. On the phone the icon
 * stands alone (owner, 2026-12-11: names beside the dots squeezed
 * everything, and a bubble looked poor): a tap turns the row into the
 * name in big and the page's month figure, another tap brings the dots
 * back. A wide card writes the name beside the icon.
 */
function DotRow({
  name,
  icon,
  color,
  fallback,
  cells,
}: {
  name: string
  icon: string | null
  color: string | null
  fallback?: LucideIcon
  cells: readonly Cell[]
}) {
  const [open, setOpen] = useState(false)
  const toggle = () => setOpen((o) => !o)
  return (
    <li
      className="grid items-center justify-items-center gap-x-1"
      style={{ gridTemplateColumns: columns(cells.length) }}
    >
      <button
        type="button"
        aria-label={name}
        aria-expanded={open}
        onClick={toggle}
        className="touch-hitbox focus-visible:ring-ring/50 relative flex max-w-56 min-w-0 items-center gap-2 justify-self-start rounded-lg text-left outline-none focus-visible:ring-[3px] @[672px]:w-56"
      >
        <CategoryIcon icon={icon} color={color} fallback={fallback} />
        <span aria-hidden className="hidden truncate @[672px]:inline">
          {name}
        </span>
      </button>
      {open ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={`${name} : revoir les mois`}
          className="flex w-full min-w-0 items-center gap-3 justify-self-stretch pl-2 text-left outline-none"
          style={{ gridColumn: '2 / -1' }}
        >
          <span className="min-w-0 flex-1 truncate text-lg font-semibold">
            {name}
          </span>
          <MonthFigure cell={cells.at(-1)} />
        </button>
      ) : (
        cells.map((cell) => (
          <MonthDot
            key={cell.month}
            cell={cell}
            color={color ?? 'var(--chart-other)'}
          />
        ))
      )}
    </li>
  )
}

/**
 * « Réel vs cible »: each category's last months as a row of dots (the
 * owner's « C · Pastilles », 2026-12-11, for the phone: the old table was
 * cut), amber where it went over; the amounts are each dot's name, the
 * category is its icon (a tap opens its name). The total closes the list.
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
          className="text-muted-foreground grid justify-items-center gap-x-1 text-xs"
          style={{ gridTemplateColumns: columns(history.months.length) }}
        >
          <span className="w-7 @[672px]:w-56" />
          {history.months.map((month, i) => {
            const short = formatMonthShort(month)
            return (
              <span
                key={month}
                className={cn(i === last && 'text-foreground font-semibold')}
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
              name={category.name}
              icon={category.icon}
              color={category.color}
              cells={category.months}
            />
          ))}
          <DotRow
            name="Total"
            icon={null}
            color="var(--primary)"
            fallback={SigmaIcon}
            cells={totals}
          />
        </ul>
      </CardContent>
    </Card>
  )
}
