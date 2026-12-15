import {
  Card,
  CardContent,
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
import { SectionTitle } from './SectionTitle'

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

/** A dot's size (bigger from 672px of card). */
const DOT = 'size-[26px] @[672px]:size-8'
/**
 * The rows' grid: the icon, then one 44px-wide column at least per month,
 * so that each dot keeps its whole touch target (#668). A narrow card shows
 * the last 4 months, then 5, then 6 as it widens (icon + n × 44 + padding).
 */
const GRID = {
  gridTemplateColumns: 'minmax(44px, auto)',
  gridAutoColumns: 'minmax(44px, 1fr)',
  gridAutoFlow: 'column',
} satisfies CSSProperties
/** Hides the oldest months on a narrow card; `fromEnd` 0 is the last month. */
function olderMonth(fromEnd: number, display: 'grid' | 'block'): string {
  if (fromEnd === 4)
    return display === 'grid' ? 'hidden @[286px]:grid' : 'hidden @[286px]:block'
  if (fromEnd >= 5)
    return display === 'grid' ? 'hidden @[330px]:grid' : 'hidden @[330px]:block'
  return ''
}

/**
 * One month's dot (the owner's « C · Pastilles », 2026-12-11: « plus
 * lisible »): a pale disc of the category's colour, filled from its centre
 * as far as the target is used; full amber with a « ! » once over (#959:
 * no red). No target: the pale disc alone.
 */
function MonthDot({
  cell,
  color,
  onOpen,
  className,
}: {
  cell: Cell
  color: string
  onOpen: () => void
  className?: string
}) {
  const over = cell.status === 'over'
  const share =
    cell.targetCents === null || cell.targetCents <= 0
      ? 0
      : Math.min(cell.spentCents / cell.targetCents, 1)
  return (
    <button
      type="button"
      aria-label={describe(cell)}
      title={describe(cell)}
      data-status={cell.status ?? 'none'}
      onClick={onOpen}
      className={cn(
        'touch-hitbox focus-visible:ring-ring/50 relative grid place-items-center rounded-full outline-none focus-visible:ring-[3px]',
        DOT,
        over
          ? 'bg-chart-over text-xs leading-none font-bold text-white'
          : 'bg-[color-mix(in_oklab,var(--dot)_16%,var(--card))]',
        className,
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
    </button>
  )
}

/** « Août », the month alone (the year is the card's). */
function monthWord(month: string): string {
  const word = formatMonthLong(month).replace(/\s\d{4}$/, '')
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * The open row's words, in its own colour (owner, 2026-12-11: grey on the
 * tint and plain black looked messy): the name with its month in small
 * under it, the amount alone on the right; the name and the spent amount
 * in the category's deep ink, the month and the target in a softer one.
 */
function OpenMonth({ name, cell }: { name: string; cell: Cell }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-lg leading-tight font-medium text-[color:var(--ink)]">
          {name}
        </span>
        <span className="text-[13px] leading-none text-[color:var(--ink-soft)]">
          {monthWord(cell.month)}
        </span>
      </span>
      <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
        <span className="font-semibold text-[color:var(--ink)]">
          {formatBudgetAmount(cell.spentCents)}
        </span>
        {cell.targetCents !== null && (
          <span className="text-[color:var(--ink-soft)]">
            {' '}
            / {formatBudgetAmount(cell.targetCents)}
          </span>
        )}
      </span>
    </>
  )
}

/**
 * A row: the category's icon, then a dot per month. On the phone the icon
 * stands alone (owner, 2026-12-11: names beside the dots squeezed
 * everything, and a bubble looked poor). A tap on a dot (or on the icon,
 * for the page's month) turns the whole row into that month: tinted with
 * the category's colour (amber when over), the name in big, the month and
 * « spent / target »; another tap brings the dots back. A wide card writes
 * the name beside the icon.
 */
function DotRow({
  name,
  icon,
  color,
  fallback,
  cells,
  shown,
  setShown,
}: {
  name: string
  icon: string | null
  color: string | null
  fallback?: LucideIcon
  cells: readonly Cell[]
  /** The month shown instead of the dots, or null. */
  shown: number | null
  setShown: (month: number | null) => void
}) {
  const dot = color ?? 'var(--chart-other)'
  const cell = shown === null ? undefined : cells[shown]
  const close = () => setShown(null)
  return (
    <li
      data-open={cell ? 'true' : undefined}
      className={cn(
        'items-center rounded-2xl px-2 py-1',
        cell ? 'flat-fill flex' : 'grid justify-items-center',
      )}
      style={
        {
          ...(cell ? {} : GRID),
          '--fill': cell?.status === 'over' ? 'var(--chart-over)' : dot,
          // The open row's inks, from its own colour.
          '--ink': 'color-mix(in oklab, var(--fill) 55%, var(--foreground))',
          '--ink-soft':
            'color-mix(in oklab, color-mix(in oklab, var(--fill) 60%, var(--foreground)) 70%, transparent)',
        } as CSSProperties
      }
    >
      <button
        type="button"
        aria-label={name}
        aria-expanded={cell !== undefined}
        onClick={() => setShown(cell ? null : cells.length - 1)}
        className="touch-hitbox focus-visible:ring-ring/50 relative flex max-w-56 min-w-0 items-center gap-2 justify-self-start rounded-lg text-left outline-none focus-visible:ring-[3px] @[672px]:w-56"
      >
        <CategoryIcon icon={icon} color={color} fallback={fallback} />
        <span aria-hidden className="hidden truncate @[672px]:inline">
          {name}
        </span>
      </button>
      {cell ? (
        <button
          type="button"
          onClick={close}
          aria-label={`${name}, ${describe(cell)} : revoir les mois`}
          className="flex min-w-0 flex-1 items-center gap-3 pl-2 text-left outline-none"
        >
          <OpenMonth name={name} cell={cell} />
        </button>
      ) : (
        cells.map((c, i) => (
          <MonthDot
            key={c.month}
            cell={c}
            color={dot}
            onOpen={() => setShown(i)}
            className={olderMonth(cells.length - 1 - i, 'grid')}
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
 * category is its icon; a tap opens the row on a month. The total closes the list.
 */
export function BudgetHistory({ history }: { history: BudgetHistoryDto }) {
  // One row open at a time, on one month.
  const [open, setOpen] = useState<{ row: string; month: number } | null>(null)
  if (history.categories.length === 0) return null
  const last = history.months.length - 1
  const showFor = (row: string) => ({
    shown: open?.row === row ? open.month : null,
    setShown: (month: number | null) =>
      setOpen(month === null ? null : { row, month }),
  })
  const totals: Cell[] = history.totals.map((total) => ({
    ...total,
    targetCents: total.targetCents === 0 ? null : total.targetCents,
  }))
  return (
    <section role="region" aria-label="Réel vs cible" className="space-y-3">
      <SectionTitle title="Réel vs cible" />
      <Card size="sm">
        <CardContent className="@container space-y-3.5">
          <div
            aria-hidden
            className="text-muted-foreground grid justify-items-center px-2 text-xs"
            style={GRID}
          >
            <span className="w-7 @[672px]:w-56" />
            {history.months.map((month, i) => {
              const short = formatMonthShort(month)
              return (
                <span
                  key={month}
                  className={cn(
                    i === last && 'text-foreground font-semibold',
                    olderMonth(last - i, 'block'),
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
                name={category.name}
                icon={category.icon}
                color={category.color}
                cells={category.months}
                {...showFor(category.categoryId)}
              />
            ))}
            <DotRow
              name="Total"
              icon={null}
              color="var(--primary)"
              fallback={SigmaIcon}
              cells={totals}
              {...showFor('total')}
            />
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
