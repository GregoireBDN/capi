import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { GiftIcon } from 'lucide-react'
import type { AccountDto } from '#/api/types.gen'
import { daysBetween } from '#/components/dates'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { accountsQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { GIFT_CARD_SOON_DAYS, leftShare } from './GiftCardAccount'

/** The open gift cards, the one ending first on top (#941). */
export function openGiftCards(accounts: readonly AccountDto[]): AccountDto[] {
  return accounts
    .filter((account) => account.type === 'gift_card' && !account.archivedAt)
    .sort((a, b) =>
      (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'),
    )
}

/**
 * The dashboard's gift cards (#941, the owner's « B · Jauge »): one row per
 * open card, its name, a bar of what is left, the amount and its last day;
 * nothing while there is none. A tap opens the card.
 */
export function GiftCardsChip({ today }: { today: string }) {
  const accounts = useQuery(accountsQuery)
  const cards = openGiftCards(accounts.data ?? [])
  if (cards.length === 0) return null
  return (
    <ul aria-label="Cartes cadeaux" className="space-y-3">
      {cards.map((card) => (
        <li key={card.id}>
          <GiftCardRow card={card} today={today} />
        </li>
      ))}
    </ul>
  )
}

function GiftCardRow({ card, today }: { card: AccountDto; today: string }) {
  const soon =
    card.expiresOn !== null &&
    daysBetween(today, card.expiresOn) <= GIFT_CARD_SOON_DAYS
  return (
    <Link
      to={ROUTES.account}
      params={{ accountId: card.id }}
      className="glass-card rounded-card flex min-h-[64px] items-center gap-3 px-4 py-2"
    >
      <span
        aria-hidden
        className="bg-chart-5/15 text-chart-5 grid size-[40px] shrink-0 place-items-center rounded-full [&_svg]:size-[20px]"
      >
        <GiftIcon />
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="block truncate font-medium">
          {card.institution ?? card.name}
        </span>
        <span
          aria-hidden
          className="bg-glass-fill block h-1.5 overflow-hidden rounded-full"
        >
          <span
            className="bg-chart-5 block h-full rounded-full"
            style={{ width: `${leftShare(card)}%` }}
          />
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(card.balanceCents ?? 0)}
        </span>
        {card.expiresOn && (
          <span
            className={cn(
              'block text-sm whitespace-nowrap',
              soon
                ? 'text-warning-foreground dark:text-warning'
                : 'text-muted-foreground',
            )}
          >
            <span className="sr-only">expire le </span>
            {formatShortDay(card.expiresOn, card.expiresOn.slice(0, 4))}
          </span>
        )}
      </span>
    </Link>
  )
}
