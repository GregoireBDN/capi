import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { formatRelativeDay, formatShortDay, upcomingDebits } from './format'
import { OUTSIDE_WALLET_COLOR, walletFill } from './wallet'
import { WalletMonogram } from './WalletMonogram'

/**
 * The next debit, as a big card in the item's own colour (« B ·
 * Portefeuille »): its name, its day, its amount and how soon. It replaces
 * the strip of monograms and dates, which said neither the name nor the
 * amount. A tap opens the item. Hidden when nothing is due within 30 days.
 */
export function NextChargeCard({
  items,
  today,
  colors,
  onOpen,
}: {
  items: readonly RecurringItemDto[]
  today: string
  /** The wallet's colours, so a subscription keeps its card's colour. */
  colors: ReadonlyMap<string, string>
  onOpen: (item: RecurringItemDto) => void
}) {
  const next = upcomingDebits(items, today).at(0)
  if (next === undefined) return null
  const { item, date, last } = next
  const color = colors.get(item.id) ?? OUTSIDE_WALLET_COLOR
  const variable = item.amountType === 'variable'
  const amount = `${variable ? '~ ' : ''}${formatCents(item.typicalAmountCents)}`
  const when = formatRelativeDay(date, today)
  return (
    <section aria-label="Prochain prélèvement" className="space-y-2">
      <button
        type="button"
        onClick={() => onOpen(item)}
        aria-label={`Prochain prélèvement : ${item.name}, ${amount}, ${when}${last ? ', dernière échéance' : ''}`}
        className="focus-visible:ring-ring/50 relative block w-full overflow-hidden rounded-[1.25rem] p-4 text-left text-white shadow-[0_18px_30px_-18px_rgb(0_0_0/0.55)] outline-none focus-visible:ring-[3px] active:scale-[0.99] motion-safe:transition-transform"
        style={{ background: walletFill(color) }}
      >
        {/* A soft light disc in the corner: the card's sheen. */}
        <span
          aria-hidden="true"
          className="absolute -top-10 -right-10 size-40 rounded-full bg-white/12"
        />
        <span aria-hidden="true" className="relative block space-y-3">
          <span className="flex items-center gap-3">
            <WalletMonogram name={item.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.875rem] font-semibold">
                {item.name}
              </span>
              <span className="block text-[0.6875rem] text-white/85">
                {capitalized(formatShortDay(date))}
                {last ? ' · dernière échéance' : ''}
              </span>
            </span>
          </span>
          <span className="flex items-end justify-between gap-3">
            <span className="font-figure text-[2.125rem] leading-none whitespace-nowrap">
              {amount}
            </span>
            <span
              className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[0.6875rem] font-bold whitespace-nowrap"
              style={{ color: `color-mix(in oklab, ${color} 75%, black)` }}
            >
              {when}
            </span>
          </span>
        </span>
      </button>
    </section>
  )
}

/** « dim. 27 déc. » → « Dim. 27 déc. ». */
function capitalized(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
