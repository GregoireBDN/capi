import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CategoryIcon,
  cn,
  formatMonthLong,
  formatMonthShort,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@capi/ui'
import { SigmaIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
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

/**
 * A row's category as its icon alone on the phone (owner, 2026-12-11:
 * names beside the dots squeezed everything): a tap shows its name in a
 * small bubble, and the button carries it for screen readers. A wide card
 * has room for the name beside the icon.
 */
function NameKey({
  name,
  icon,
  color,
  fallback,
}: {
  name: string
  icon: string | null
  color: string | null
  fallback?: LucideIcon
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={name}
          className="touch-hitbox focus-visible:ring-ring/50 relative flex max-w-56 min-w-0 items-center gap-2 justify-self-start rounded-lg text-left outline-none focus-visible:ring-[3px] @[672px]:w-56"
        >
          <CategoryIcon icon={icon} color={color} fallback={fallback} />
          {/* Room for the name on a wide card (a computer). */}
          <span aria-hidden className="hidden truncate @[672px]:inline">
            {name}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-auto px-3 py-2">
        {name}
      </PopoverContent>
    </Popover>
  )
}

/** A row of the grid: its icon, then a dot per month. */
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
      className="grid items-center justify-items-center gap-x-1"
      style={{ gridTemplateColumns: columns(cells.length) }}
    >
      {name}
      {cells.map((cell) => (
        <MonthDot key={cell.month} cell={cell} color={color} />
      ))}
    </li>
  )
}

/**
 * « Réel vs cible »: each category's last months as a row of dots (the
 * owner's « C · Pastilles », 2026-12-11, for the phone: the old table was
 * cut), amber where it went over; the amounts are each dot's name, the
 * category is its icon (a tap names it). The total closes the list.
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
              name={
                <NameKey
                  name={category.name}
                  icon={category.icon}
                  color={category.color}
                />
              }
              cells={category.months}
              color={category.color ?? 'var(--chart-other)'}
            />
          ))}
          <DotRow
            name={
              <NameKey
                name="Total"
                icon={null}
                color="var(--primary)"
                fallback={SigmaIcon}
              />
            }
            cells={totals}
            color="var(--primary)"
          />
        </ul>
      </CardContent>
    </Card>
  )
}
