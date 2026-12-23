import {
  Button,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ChevronRightIcon,
  ReceiptIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { withModule } from '#/lib/modules'
import { formatWholeEuros } from '@capi/shared/money'
import { accountsQuery } from '#/lib/queries'
import { DAY_MONTH, OfferItem } from './OfferItem'
import type { OfferKind } from './OfferItem'
import { envelopeOffersQuery, envelopesQuery } from './queries'

/** Rows shown before « Voir les … autres »: the screen stays light. */
const SHOWN = 3

/** Each kind's disc: money in green, a transfer blue, an expense orange. */
const KIND_LOOK: Record<
  OfferKind,
  { icon: ReactNode; color: string; label: string }
> = {
  saving: {
    icon: <ArrowDownLeftIcon />,
    color: 'var(--chart-income)',
    label: 'Épargne arrivée',
  },
  transfer: {
    icon: <ArrowLeftRightIcon />,
    color: 'var(--chart-1)',
    label: 'Virement sorti',
  },
  expense: {
    icon: <ReceiptIcon />,
    color: 'var(--chart-expense)',
    label: 'Dépense',
  },
}

type Offer = { kind: OfferKind; offer: EnvelopeOfferDto }

/**
 * « À ranger » (#428; « Z · Choisir, ajuster, Ranger », #996; « A · Une
 * ligne par mouvement », #1095): savings arrived on an account with a split
 * key, transfers out that can carry an envelope's money, expenses an
 * envelope can pay, one white row each (amount, date and account); a tap
 * opens a sheet with the envelopes, « Ranger » and ✕ (`OfferItem`).
 * Nothing is attached without the owner's « Ranger ». Hidden when there is
 * nothing to offer.
 */
export function OffersCard() {
  const offers = useQuery(envelopeOffersQuery)
  const envelopes = useQuery(envelopesQuery())
  const accounts = useQuery(accountsQuery)
  const [all, setAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const data = offers.data
  if (!data) return null
  const items: Offer[] = [
    ...data.savings.map((offer) => ({ kind: 'saving' as const, offer })),
    ...data.transfers.map((offer) => ({ kind: 'transfer' as const, offer })),
    ...data.expenses.map((offer) => ({ kind: 'expense' as const, offer })),
  ]
  if (items.length === 0) return null
  const accountName = (id: string | null) =>
    (accounts.data ?? []).find((a) => a.id === id)?.name ?? ''
  const where = ({ kind, offer }: Offer) => {
    const t = offer.transaction
    if (kind === 'transfer') {
      return `${accountName(t.accountId)} → ${accountName(t.counterpartAccountId)}`
    }
    return kind === 'saving' ? accountName(t.accountId) : t.label
  }
  // Once ranged or dismissed it leaves the list, and its sheet closes.
  const opened =
    items.find((i) => i.offer.transaction.transactionId === openId) ?? null

  return (
    <section aria-labelledby="envelope-offers" className="space-y-1.5">
      <SectionTitle
        id="envelope-offers"
        title={
          <span className="flex items-center gap-2">
            À ranger
            <span className="bg-chart-4/15 text-chart-4 rounded-full px-2 text-sm font-bold tabular-nums">
              {items.length}
            </span>
          </span>
        }
      />
      <ul className="space-y-2" aria-label="À ranger">
        {(all ? items : items.slice(0, SHOWN)).map((item) => (
          <li key={`${item.kind}-${item.offer.transaction.transactionId}`}>
            <OfferRow
              item={item}
              where={where(item)}
              onOpen={() => setOpenId(item.offer.transaction.transactionId)}
            />
          </li>
        ))}
      </ul>
      {!all && items.length > SHOWN && (
        <Button
          variant="secondary"
          ghost
          size="sm"
          onClick={() => setAll(true)}
        >
          Voir les {items.length - SHOWN} autres
        </Button>
      )}
      <Sheet
        open={opened !== null}
        onOpenChange={(next) => !next && setOpenId(null)}
      >
        <SheetContent
          side="bottom"
          className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          {opened && (
            <>
              <SheetBar title={`Ranger ${signed(opened)}`} />
              <SheetDescription className="text-muted-foreground px-4 text-sm">
                {dayOf(opened)} · {where(opened)}
              </SheetDescription>
              <ul className="px-4 pt-3">
                <OfferItem
                  key={opened.offer.transaction.transactionId}
                  kind={opened.kind}
                  offer={opened.offer}
                  where={where(opened)}
                  envelopes={envelopes.data ?? []}
                  bare
                />
              </ul>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}

function signed({ kind, offer }: Offer) {
  const amount = formatWholeEuros(Math.abs(offer.transaction.amountCents))
  return `${kind === 'saving' ? '+' : '−'}${amount}`
}

function dayOf({ offer }: Offer) {
  return DAY_MONTH.format(
    new Date(`${offer.transaction.bookingDate}T00:00:00Z`),
  )
}

/** One movement to range: its kind's disc, the amount, day and account. */
function OfferRow({
  item,
  where,
  onOpen,
}: {
  item: Offer
  where: string
  onOpen: () => void
}) {
  const look = KIND_LOOK[item.kind]
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${look.label} ${signed(item)}, ${dayOf(item)}, ${where} : ranger`}
      className="card-surface focus-visible:ring-ring flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left outline-none focus-visible:ring-2"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        style={{
          background: `color-mix(in srgb, ${look.color} 16%, transparent)`,
          color: look.color,
        }}
      >
        {look.icon}
      </span>
      <span aria-hidden className="min-w-0 flex-1">
        <span className="block font-bold whitespace-nowrap tabular-nums">
          {signed(item)}
        </span>
        <span className="text-muted-foreground block truncate text-sm">
          {dayOf(item)} · {where}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
    </button>
  )
}

/** `OffersCard` while the envelopes module is on (#982), for the core screens. */
export const OffersCardIfOn = withModule('envelopes', OffersCard)
