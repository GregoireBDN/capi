import { cn } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'
import { RecurringAvatar, WalletAvatar } from './RecurringAvatar'
import { walletColors, walletFill } from './wallet'
import { MosaicTile, RowBody } from './RecurringRow'
import { formatCents } from '#/lib/money'
import { SectionTitle } from '#/components/shared'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'

interface RecurringListProps {
  title: string
  /** The section's colour (#767), a disc before its title. */
  color?: string
  items: RecurringItemDto[]
  /** The page's biggest monthly cost, so every section's bars compare. */
  maxMonthlyCents?: number
  today: string
  onEdit: (item: RecurringItemDto) => void
  /**
   * `wallet` (« B · Portefeuille »): each item a card in its own vivid
   * colour, white text and bar; `mosaic`: tiles of their colour two a row,
   * the biggest across; `rows` (default): rows in one white card.
   */
  look?: 'rows' | 'wallet' | 'mosaic'
}

/** A section's items in the order shown: the biggest monthly cost first. */
function byMonthlyShare(items: readonly RecurringItemDto[]) {
  return [...items].sort(
    (a, b) =>
      monthlyShare(b) - monthlyShare(a) || a.name.localeCompare(b.name, 'fr'),
  )
}

/** What a row's bar measures: the owner's part of a month (#359). */
export function monthlyShare(item: RecurringItemDto) {
  return Math.round(item.ownYearlyCostCents / 12)
}

/**
 * One group of confirmed items (#545, the owner's « A · Barres »), the
 * biggest first. Each row: the item's monogram (a ring for a prepaid plan),
 * its name and amount per period, a bar of its monthly cost against the
 * page's biggest one (`maxMonthlyCents`), and under it the next date and
 * what changed (price, end, a charge after the end). Tapping a row opens
 * the editor.
 */
export function RecurringList({
  title,
  color,
  items,
  today,
  onEdit,
  maxMonthlyCents,
  look = 'rows',
}: RecurringListProps) {
  const wallet = look === 'wallet'
  if (items.length === 0) return null
  const headingId = `recurring-${title.replace(/\W+/g, '-').toLowerCase()}`
  const credit = items[0].direction === 'credit'
  const activeYearly = items
    .filter((item) => item.active && !item.ended)
    // The owner's part of an item shared with a contact (#359).
    .reduce((sum, item) => sum + item.ownYearlyCostCents, 0)
  const sorted = byMonthlyShare(items)
  const colors =
    look === 'rows' ? null : walletColors(sorted, color ?? 'var(--primary)')
  const max = Math.max(maxMonthlyCents ?? 0, ...sorted.map(monthlyShare), 1)
  return (
    <section aria-labelledby={headingId} className="space-y-1">
      {/* Bold above its card like every E section (#1096), its colour's
          disc before it, what it costs a month at its end. */}
      <SectionTitle
        id={headingId}
        level={3}
        wrap
        title={
          <span className="flex items-center gap-2">
            {color && (
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
            )}
            {title}
          </span>
        }
        end={
          <span className="text-muted-foreground shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
            {credit ? '+' : ''}
            {formatCents(Math.round(activeYearly / 12))}
            <span className="sr-only"> par mois</span>
          </span>
        }
      />
      <ul
        className={cn(
          look === 'rows' && ROW_LIST,
          look === 'wallet' && 'space-y-2',
          // Two tiles a row, the biggest across (« B · Mosaïque »).
          look === 'mosaic' && 'grid grid-cols-2 gap-2',
        )}
      >
        {sorted.map((item) => {
          const own = colors?.get(item.id)
          if (look === 'mosaic' && own) {
            const lead = item === sorted[0]
            return (
              <li key={item.id} className={cn(lead && 'col-span-2')}>
                <MosaicTile
                  item={item}
                  today={today}
                  credit={credit}
                  max={max}
                  color={own}
                  lead={lead}
                  onOpen={() => onEdit(item)}
                />
              </li>
            )
          }
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label={`Modifier ${item.name}`}
                data-active={item.active}
                data-look={look}
                style={own ? { background: walletFill(own) } : undefined}
                className={cn(
                  wallet
                    ? // A card of its own colour: white text, its signals
                      // and the « / an » after the amount white too.
                      'focus-visible:ring-ring/50 relative w-full overflow-hidden rounded-[1.125rem] text-left text-white shadow-[0_10px_20px_-14px_rgb(0_0_0/0.6)] outline-none focus-visible:ring-[3px] active:scale-[0.99] data-[active=false]:grayscale motion-safe:transition-transform [&_span]:text-inherit!'
                    : ROW_BUTTON,
                  'flex min-w-0 items-center gap-3 px-3 py-2 data-[active=false]:opacity-60',
                  wallet && 'py-2.5',
                )}
              >
                {wallet ? (
                  <WalletAvatar item={item} today={today} />
                ) : (
                  <RecurringAvatar item={item} today={today} />
                )}
                <RowBody
                  item={item}
                  today={today}
                  credit={credit}
                  max={max}
                  onColor={wallet}
                />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
