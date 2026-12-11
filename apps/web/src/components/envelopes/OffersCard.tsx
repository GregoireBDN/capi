import { Button, Card, CardContent, CardHeader, CardTitle } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from '@capi/ui/lib/utils'
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { formatCalendarDate, formatWholeEuros } from '#/lib/money'
import { accountsQuery } from '#/lib/queries'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  applySplit,
  attachToEnvelope,
  dismissOffer,
  envelopeErrorMessage,
  envelopeOffersQuery,
  envelopesQuery,
} from './queries'

/** Offers shown before « Voir les … autres »: the screen stays light. */
const SHOWN = 2

type OfferKind = 'saving' | 'transfer' | 'expense'

/**
 * « À ranger » (#428, proposal 1; drawn « X · En flèches », #996): money
 * that came in (+400 € → the envelopes by the account's key, « Ranger »)
 * or went out (−1 000 € ← tap the envelope it came from: transfers out
 * that can carry an envelope's money, expenses an envelope can pay).
 * Nothing is attached without the owner: a tap, or ✕. Hidden when there is
 * nothing to offer.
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
  const look = (id: string) =>
    (envelopes.data ?? []).find((e) => e.id === id) ?? {
      icon: null,
      color: null,
    }

  return (
    <Card aria-labelledby="envelope-offers">
      <CardHeader>
        <CardTitle id="envelope-offers" className="flex items-center gap-2">
          À ranger
          <span className="bg-chart-4/15 text-chart-4 rounded-full px-2 text-sm font-bold tabular-nums">
            {items.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-5" aria-label="À ranger">
          {(all ? items : items.slice(0, SHOWN)).map(({ kind, offer }) => (
            <OfferRow
              key={`${kind}-${offer.transaction.transactionId}`}
              kind={kind}
              offer={offer}
              accountName={accountName}
              look={look}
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
      </CardContent>
    </Card>
  )
}

function OfferRow({
  kind,
  offer,
  accountName,
  look,
}: {
  kind: OfferKind
  offer: EnvelopeOfferDto
  accountName: (id: string | null) => string
  look: (id: string) => { icon: string | null; color: string | null }
}) {
  const queryClient = useQueryClient()
  const t = offer.transaction
  const amount = Math.abs(t.amountCents)
  const done = {
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Rangé')
    },
    onError: (e: unknown) => toast.error(envelopeErrorMessage(e)),
  }
  const split = useMutation({
    mutationFn: () => applySplit(t.transactionId),
    ...done,
  })
  const attach = useMutation({
    mutationFn: (envelopeId: string) =>
      attachToEnvelope(envelopeId, t.transactionId),
    ...done,
  })
  const dismiss = useMutation({
    mutationFn: () => dismissOffer(t.transactionId),
    onSuccess: () => afterEnvelopesChanged(queryClient),
    onError: done.onError,
  })
  const busy = split.isPending || attach.isPending || dismiss.isPending
  const incoming = kind === 'saving'
  const where =
    kind === 'transfer'
      ? `${accountName(t.accountId)} → ${accountName(t.counterpartAccountId)}`
      : kind === 'saving'
        ? accountName(t.accountId)
        : t.label

  return (
    <li className="space-y-2.5">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1">
          <span className="block text-xl font-bold whitespace-nowrap tabular-nums">
            {incoming ? '+' : '−'}
            {formatWholeEuros(amount)}
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            {formatCalendarDate(t.bookingDate)} · {where}
          </span>
        </p>
        <button
          type="button"
          aria-label="Non, laisser"
          disabled={busy}
          onClick={() => dismiss.mutate()}
          className="glass-bar text-muted-foreground focus-visible:ring-ring touch-hitbox relative grid size-9 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-50"
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      </div>
      <div className="flex items-start gap-2">
        {incoming ? (
          <ArrowRightIcon
            aria-label="vers"
            className="text-primary/60 mt-2 size-5 shrink-0"
          />
        ) : (
          <ArrowLeftIcon
            aria-label="pris dans"
            className="text-primary/60 mt-2 size-5 shrink-0"
          />
        )}
        <ul className="flex min-w-0 flex-1 flex-wrap gap-x-1 gap-y-2">
          {offer.envelopes.map((e) => {
            const cents = incoming
              ? e.amountCents
              : Math.min(e.amountCents, amount)
            const chip = (
              <>
                <EnvelopeAvatar
                  envelope={look(e.envelopeId)}
                  size="md"
                  className="max-[352px]:size-7"
                />
                <span className="text-[0.68rem] font-bold whitespace-nowrap tabular-nums">
                  {formatWholeEuros(cents)}
                </span>
              </>
            )
            return (
              <li key={e.envelopeId}>
                {incoming ? (
                  <span
                    className="flex min-w-11 flex-col items-center gap-0.5"
                    title={e.name}
                  >
                    {chip}
                    <span className="sr-only">{e.name}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`De ${e.name}, ${formatWholeEuros(cents)}`}
                    onClick={() => attach.mutate(e.envelopeId)}
                    className={cn(
                      'focus-visible:ring-ring flex min-w-11 flex-col items-center gap-0.5 rounded-xl outline-none focus-visible:ring-2 disabled:opacity-50',
                      attach.isPending &&
                        attach.variables === e.envelopeId &&
                        'animate-pulse',
                    )}
                  >
                    {chip}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      {incoming && (
        <Button
          className="w-full"
          loading={split.isPending}
          disabled={busy}
          onClick={() => split.mutate()}
        >
          Ranger
        </Button>
      )}
    </li>
  )
}
