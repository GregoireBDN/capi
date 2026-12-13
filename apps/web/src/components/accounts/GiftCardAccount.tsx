import { Button, EmptyState, Skeleton, cn } from '@capi/ui'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ArchiveIcon, ClockIcon, PlusIcon, ReceiptIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { daysBetween } from '#/components/dates'
import { ManualTransactionSheet } from '#/components/expenses'
import { displayLabel } from '#/components/shared'
import { Amount, transactionListQuery } from '#/components/transactions'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'

/** Rows of the card's purchases shown on its page (a card has a few). */
const ROWS = 20
/** From this many days before its last day, the date turns amber. */
export const GIFT_CARD_SOON_DAYS = 30

/**
 * The big figure (#1087): whole euros, or euros with the cents at 60 %.
 */
export function GiftCardFigure({
  cents,
  className,
}: {
  cents: number
  className?: string
}) {
  const text = cents % 100 === 0 ? formatWholeEuros(cents) : formatCents(cents)
  const match = /^(.*?)(,\d{2})(\s?€)$/.exec(text)
  return (
    <p className={cn('font-figure whitespace-nowrap', className)}>
      {match ? (
        <>
          {match[1]}
          <span className="text-[0.6em] tracking-normal">
            {match[2]}
            {match[3]}
          </span>
        </>
      ) : (
        text
      )}
    </p>
  )
}

/** What is left as a share of what was put on the card, 0 to 100. */
export function leftShare(account: AccountDto): number {
  const credit = account.creditCents ?? 0
  if (credit <= 0) return 0
  return Math.min(
    100,
    Math.max(0, ((account.balanceCents ?? 0) / credit) * 100),
  )
}

/** The card's last day as a pill, amber in its last month. */
export function ExpiryPill({
  expiresOn,
  today,
}: {
  expiresOn: string
  today: string
}) {
  const soon = daysBetween(today, expiresOn) <= GIFT_CARD_SOON_DAYS
  return (
    <span
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium [&_svg]:size-4',
        soon ? 'bg-warning/25 text-warning-foreground' : 'bg-glass-fill',
      )}
    >
      <ClockIcon aria-hidden />
      <span className="sr-only">Expire le </span>
      {formatShortDay(expiresOn, today.slice(0, 4))}
    </span>
  )
}

/**
 * A gift card's page (#941, the owner's « B · Jauge »): the top on the page,
 * no card (direction E): what is left as the big figure, « sur 200 € », one
 * bar that empties, its last day; then « Un achat » and its purchases.
 */
export function GiftCardAccount({
  account,
  writable,
  today,
}: {
  account: AccountDto
  writable: boolean
  today: string
}) {
  const [adding, setAdding] = useState(false)
  const latest = useInfiniteQuery(
    transactionListQuery({ accountId: account.id }, 'date_desc'),
  )
  const rows = latest.data?.pages[0]?.items.slice(0, ROWS) ?? []
  const closed = account.archivedAt !== null
  return (
    <>
      <section aria-label="Sur la carte" className="space-y-3 px-1">
        <div>
          <GiftCardFigure
            cents={account.balanceCents ?? 0}
            className="text-[60px]"
          />
          {account.creditCents != null && (
            <p className="text-muted-foreground">
              sur {formatWholeEuros(account.creditCents)}
            </p>
          )}
        </div>
        <div
          aria-hidden
          className="bg-glass-fill h-2.5 overflow-hidden rounded-full"
        >
          <div
            className="bg-chart-5 h-full rounded-full"
            style={{ width: `${leftShare(account)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {closed ? (
            <span className="bg-glass-fill inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium [&_svg]:size-4">
              <ArchiveIcon aria-hidden />
              Fermée
            </span>
          ) : (
            account.expiresOn && (
              <ExpiryPill expiresOn={account.expiresOn} today={today} />
            )
          )}
        </div>
      </section>

      {writable && !closed && (
        <Button
          className="w-full"
          iconStart={<PlusIcon />}
          onClick={() => setAdding(true)}
        >
          Un achat
        </Button>
      )}

      <section aria-labelledby="gift-card-rows" className="space-y-2">
        <h2 id="gift-card-rows" className="px-1 text-lg font-semibold">
          Achats
        </h2>
        <div className="glass-card rounded-card px-4 py-1">
          {latest.isPending ? (
            <div className="space-y-2 py-2" aria-busy="true">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              variant="inline"
              icon={<ReceiptIcon />}
              title="Pas encore d’achat"
            />
          ) : (
            <ul>
              {rows.map((row) => (
                <PurchaseRow key={row.id} row={row} today={today} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <ManualTransactionSheet
        open={adding}
        onOpenChange={setAdding}
        initialKind="expense"
        initialAccountId={account.id}
      />
    </>
  )
}

function PurchaseRow({ row, today }: { row: TransactionDto; today: string }) {
  return (
    <li className="flex min-h-[64px] items-center gap-3 py-2">
      <CategoryAvatar category={row.category} />
      <span className="block min-w-0 flex-1">
        <span className="block truncate font-medium">{displayLabel(row)}</span>
        <span className="text-muted-foreground block truncate text-sm">
          {[
            formatShortDay(row.bookingDate, today.slice(0, 4)),
            row.category?.name,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <Amount cents={row.amountCents} transfer={row.kind === 'transfer'} />
    </li>
  )
}
