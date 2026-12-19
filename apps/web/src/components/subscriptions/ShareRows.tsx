import { cn } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { ROW_BUTTON } from '#/lib/row-list'
import { RowAmount, RowSignals } from './RecurringRow'

/**
 * The shade of a section's colour for the item at `index` of `count`:
 * the biggest in the full colour, the smallest paler, so a section keeps
 * one colour (« A · Barre partagée », 2026-12-19).
 */
export function shadeOf(color: string, index: number, count: number) {
  const step = count > 1 ? 55 / (count - 1) : 0
  return `color-mix(in oklab, ${color} ${Math.round(100 - index * step)}%, white)`
}

/** Each item's share of the section, in whole percent. */
function percentOf(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}

/**
 * A section's global view: one bar cut into its items (biggest first, in
 * shades of the section's colour), then what it makes in a year. No date:
 * the owner wants what weighs what here, the dashboard tells what comes.
 */
export function ShareBar({
  items,
  monthly,
  color,
  yearlyCents,
}: {
  items: readonly RecurringItemDto[]
  monthly: (item: RecurringItemDto) => number
  color: string
  yearlyCents: number
}) {
  return (
    <div className="space-y-2 px-2.5 pt-1.5 pb-1">
      <div aria-hidden="true" className="flex h-2.5 gap-0.5">
        {items.map((item, index) => (
          <span
            key={item.id}
            data-slot="share-part"
            className="min-w-1.5 rounded-[0.25rem]"
            style={{
              flexGrow: Math.max(monthly(item), 1),
              background: shadeOf(color, index, items.length),
            }}
          />
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        <span className="text-foreground font-semibold tabular-nums">
          {formatWholeEuros(yearlyCents)}
        </span>{' '}
        par an
      </p>
    </div>
  )
}

/**
 * One item of a debit section: its shade, its name, its amount and its
 * share of the section, what changed as icons; a tap opens the editor.
 */
export function ShareRow({
  item,
  shade,
  monthlyCents,
  totalCents,
  today,
  onEdit,
}: {
  item: RecurringItemDto
  shade: string
  monthlyCents: number
  totalCents: number
  today: string
  onEdit: (item: RecurringItemDto) => void
}) {
  const percent = percentOf(monthlyCents, totalCents)
  return (
    <button
      type="button"
      onClick={() => onEdit(item)}
      aria-label={`Modifier ${item.name}`}
      data-active={item.active}
      className={cn(
        ROW_BUTTON,
        'flex min-w-0 items-center gap-2.5 px-2.5 py-2 text-[0.75rem] data-[active=false]:opacity-55',
      )}
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-[0.2rem]"
        style={{ background: shade }}
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 truncate">{item.name}</span>
        {!item.active && <span className="sr-only">Inactif</span>}
        <RowSignals item={item} today={today} credit={false} />
      </span>
      <span
        className={cn(
          'shrink-0 font-semibold whitespace-nowrap tabular-nums',
          item.ended && 'line-through',
        )}
      >
        <RowAmount item={item} credit={false} />
      </span>
      <span className="text-muted-foreground w-7 shrink-0 text-right text-[0.5625rem] tabular-nums max-[359px]:hidden">
        {percent} %
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="text-muted-foreground -ms-1 size-4 shrink-0"
      />
    </button>
  )
}
