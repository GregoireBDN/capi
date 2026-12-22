import { cn } from '@capi/ui'
import { PencilIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import {
  formatAmountPerPeriod,
  formatDayMonth,
  formatPrepaid,
  formatPriceChange,
} from './format'
import { SubscriptionMark } from './SubscriptionMark'
import { walletFill } from './wallet'

/** When it comes next (or came last), in a few words. */
function dueText(item: RecurringItemDto, today: string): string {
  const next = item.termMonths ? item.renewalDate : item.nextExpectedDate
  if (next && (item.endedOn === null || next < item.endedOn)) {
    return `${item.termMonths ? 'Renouvelé' : 'Prochain'} le ${formatDayMonth(next, today)}`
  }
  return `Dernier le ${formatDayMonth(item.lastSeenDate, today)}`
}

/** « ↗ +1,50 € depuis septembre » (#545), on the card. */
function PriceChange({
  item,
  today,
}: {
  item: RecurringItemDto
  today: string
}) {
  const text = formatPriceChange(item, today)
  if (!text) return null
  const Icon =
    (item.priceChangeCents ?? 0) > 0 ? TrendingUpIcon : TrendingDownIcon
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[13px] font-medium">
      <Icon aria-hidden className="size-[15px]" />
      {text}
    </p>
  )
}

/**
 * The top of a recurring item's editor (#1253, the owner's « B · Carte
 * couleur »): a card filled with its section's colour, like that section's
 * tile on the page, with its mark (a tap changes it), name, amount (a tap
 * types it, unless its payment sets it), next date and yearly cost.
 */
export function RecurringHero({
  item,
  name,
  icon,
  color,
  today,
  invalid,
  onIcon,
  onAmount,
}: {
  /** As the draft would make it (`previewItem`). */
  item: RecurringItemDto
  name: string
  icon: string | null
  color: string
  today: string
  /** The amount typed is not one. */
  invalid: boolean
  onIcon: () => void
  /** null: the amount is its payment's, not typed (prepaid). */
  onAmount: (() => void) | null
}) {
  const [amount, unit] = formatAmountPerPeriod(item).split(' / ')
  const figure = (
    <>
      <span className="font-figure text-[38px] leading-none whitespace-nowrap max-[359px]:text-[32px]">
        {item.direction === 'credit' ? '+' : ''}
        {amount}
      </span>
      <span className="ml-1.5 text-[17px] font-medium whitespace-nowrap">
        / {unit}
      </span>
    </>
  )
  const prepaid = formatPrepaid(item)
  return (
    <section
      aria-label="Résumé"
      data-slot="recurring-hero"
      className="rounded-card space-y-4 p-4 text-white"
      style={{
        background: walletFill(color),
        boxShadow: `0 14px 28px -14px color-mix(in oklab, ${color} 80%, black)`,
      }}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Changer l’icône"
          onClick={onIcon}
          className="touch-hitbox relative shrink-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-white/70"
        >
          <SubscriptionMark name={name} icon={icon} color={color} onFill />
          <span
            aria-hidden
            className="bg-primary text-primary-foreground absolute -right-1.5 -bottom-1 grid size-[20px] place-items-center rounded-full ring-2 ring-white"
          >
            <PencilIcon className="size-[11px]" />
          </span>
        </button>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[19px] leading-tight font-semibold">
            {name}
          </span>
          <span className="block truncate text-[14px]">{item.accountName}</span>
        </span>
      </div>
      <div className="space-y-2">
        {onAmount ? (
          <button
            type="button"
            aria-label={`Montant : ${amount} / ${unit}`}
            aria-invalid={invalid || undefined}
            onClick={onAmount}
            className={cn(
              '-mx-1.5 flex min-h-[44px] max-w-full items-center gap-2 rounded-xl px-1.5 text-left outline-none',
              'focus-visible:ring-[3px] focus-visible:ring-white/70',
            )}
          >
            <span>{figure}</span>
            <span
              aria-hidden
              className="grid size-[30px] shrink-0 place-items-center rounded-full bg-white/20"
            >
              <PencilIcon className="size-[15px]" />
            </span>
          </button>
        ) : (
          <p className="flex min-h-[44px] items-center">
            <span>{figure}</span>
          </p>
        )}
        {prepaid && (
          <p className="text-[14px] first-letter:uppercase">{prepaid}</p>
        )}
        {item.share && (
          <p className="text-[14px]">
            Avec {item.share.contactName} · votre part{' '}
            {formatCents(item.ownMonthlyEquivalentCents)} / mois
          </p>
        )}
        <PriceChange item={item} today={today} />
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 text-[15px] font-medium tabular-nums">
        <span>{dueText(item, today)}</span>
        <span>{formatCents(item.yearlyCostCents)} par an</span>
      </p>
    </section>
  )
}
