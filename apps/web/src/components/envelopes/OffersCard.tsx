import { Button, Card } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { withModule } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { OfferItem } from './OfferItem'
import type { OfferKind } from './OfferItem'
import { envelopeOffersQuery, envelopesQuery } from './queries'

/** Offers shown before « Voir les … autres »: the screen stays light. */
const SHOWN = 2

/**
 * « À ranger » (#428, proposal 1; « Z · Choisir, ajuster, Ranger », #996):
 * savings arrived on an account with a split key, transfers out that can
 * carry an envelope's money, expenses an envelope can pay, each an
 * `OfferItem`. Nothing is attached without the owner's « Ranger », or ✕.
 * Hidden when there is nothing to offer.
 */
export function OffersCard() {
  const offers = useQuery(envelopeOffersQuery)
  const envelopes = useQuery(envelopesQuery())
  const accounts = useQuery(accountsQuery)
  const [all, setAll] = useState(false)
  const data = offers.data
  if (!data) return null
  const items: { kind: OfferKind; offer: EnvelopeOfferDto }[] = [
    ...data.savings.map((offer) => ({ kind: 'saving' as const, offer })),
    ...data.transfers.map((offer) => ({ kind: 'transfer' as const, offer })),
    ...data.expenses.map((offer) => ({ kind: 'expense' as const, offer })),
  ]
  if (items.length === 0) return null
  const accountName = (id: string | null) =>
    (accounts.data ?? []).find((a) => a.id === id)?.name ?? ''
  const where = (kind: OfferKind, offer: EnvelopeOfferDto) => {
    const t = offer.transaction
    if (kind === 'transfer') {
      return `${accountName(t.accountId)} → ${accountName(t.counterpartAccountId)}`
    }
    return kind === 'saving' ? accountName(t.accountId) : t.label
  }

  return (
    // E (#1095): the title on the page, above its card.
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
      <Card className="p-4">
        <ul className="space-y-6" aria-label="À ranger">
          {(all ? items : items.slice(0, SHOWN)).map(({ kind, offer }) => (
            <OfferItem
              key={`${kind}-${offer.transaction.transactionId}`}
              kind={kind}
              offer={offer}
              where={where(kind, offer)}
              envelopes={envelopes.data ?? []}
            />
          ))}
        </ul>
        {!all && items.length > SHOWN && (
          <Button
            variant="secondary"
            ghost
            size="sm"
            className="mt-2"
            onClick={() => setAll(true)}
          >
            Voir les {items.length - SHOWN} autres
          </Button>
        )}
      </Card>
    </section>
  )
}

/** `OffersCard` while the envelopes module is on (#982), for the core screens. */
export const OffersCardIfOn = withModule('envelopes', OffersCard)
