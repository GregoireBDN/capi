import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { parseEurosToCents } from '#/components/budget/amount'
import { formatCalendarDate, formatWholeEuros } from '#/lib/money'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  applySplit,
  attachToEnvelope,
  dismissOffer,
  envelopeErrorMessage,
} from './queries'

export type OfferKind = 'saving' | 'transfer' | 'expense'

export interface OfferEnvelope {
  id: string
  name: string
  icon: string | null
  color: string | null
}

/** Cents as the amount field shows them (« 120 », « 12,5 »). */
function centsText(cents: number) {
  return cents % 100 === 0
    ? String(cents / 100)
    : (cents / 100).toFixed(2).replace('.', ',')
}

/**
 * One « À ranger » item (#996, the owner's « Z · Choisir, ajuster,
 * Ranger »): the signed amount, then the envelopes as discs. Money in is
 * split: every active envelope can take a part (the account's key first),
 * « libre » says what stays free. Money out came from one envelope (an
 * operation is attached to one only): tap it. A tap on an amount opens its
 * field; « Ranger » saves, ✕ dismisses.
 */
export function OfferItem({
  kind,
  offer,
  where,
  envelopes,
}: {
  kind: OfferKind
  offer: EnvelopeOfferDto
  where: string
  envelopes: readonly OfferEnvelope[]
}) {
  const queryClient = useQueryClient()
  const t = offer.transaction
  const amount = Math.abs(t.amountCents)
  const incoming = kind === 'saving'
  const holds = new Map(
    offer.envelopes.map((e) => [e.envelopeId, e.amountCents]),
  )
  const choices = incoming
    ? [
        ...offer.envelopes.map((e) => e.envelopeId),
        ...envelopes.map((e) => e.id).filter((id) => !holds.has(id)),
      ]
    : offer.envelopes.map((e) => e.envelopeId)
  const [parts, setParts] = useState<Map<string, number>>(() =>
    incoming
      ? new Map(offer.envelopes.map((e) => [e.envelopeId, e.amountCents]))
      : offer.envelopes.length === 1
        ? new Map([
            [
              offer.envelopes[0].envelopeId,
              Math.min(offer.envelopes[0].amountCents, amount),
            ],
          ])
        : new Map(),
  )
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState('')
  const total = [...parts.values()].reduce((s, c) => s + c, 0)
  const free = amount - total
  const look = (id: string) =>
    envelopes.find((e) => e.id === id) ?? {
      id,
      name: offer.envelopes.find((e) => e.envelopeId === id)?.name ?? '',
      icon: null,
      color: null,
    }
  const limit = (id: string) =>
    incoming
      ? amount - total + (parts.get(id) ?? 0)
      : Math.min(holds.get(id) ?? 0, amount)

  const done = {
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Rangé')
    },
    onError: (e: unknown) => toast.error(envelopeErrorMessage(e)),
  }
  const save = useMutation({
    mutationFn: async () => {
      const shares = [...parts].filter(([, c]) => c > 0)
      if (incoming) {
        return applySplit(t.transactionId, {
          shares: shares.map(([envelopeId, amountCents]) => ({
            envelopeId,
            amountCents,
          })),
        })
      }
      const [envelopeId, amountCents] = shares[0]
      return attachToEnvelope(envelopeId, t.transactionId, amountCents)
    },
    ...done,
  })
  const dismiss = useMutation({
    mutationFn: () => dismissOffer(t.transactionId),
    onSuccess: () => afterEnvelopesChanged(queryClient),
    onError: done.onError,
  })
  const busy = save.isPending || dismiss.isPending

  const toggle = (id: string) => {
    const next = new Map(incoming ? parts : [])
    if (parts.has(id)) {
      if (incoming) next.delete(id)
      setEditing(null)
    } else {
      next.set(id, Math.max(limit(id), 0))
    }
    setParts(next)
  }
  const edit = (id: string) => {
    if (!parts.has(id)) toggle(id)
    setEditing(id)
    setText(centsText(parts.get(id) ?? Math.max(limit(id), 0)))
  }
  const typed = (value: string) => {
    setText(value)
    const cents = parseEurosToCents(value)
    if (editing === null || cents === null) return
    setParts(new Map(parts).set(editing, Math.min(cents, limit(editing))))
  }

  return (
    <li className="space-y-2.5">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xl font-bold whitespace-nowrap tabular-nums">
              {incoming ? '+' : '−'}
              {formatWholeEuros(amount)}
            </span>
            <span
              className={cn(
                'text-sm font-semibold whitespace-nowrap',
                incoming ? 'text-chart-delta-good' : 'text-chart-4',
              )}
            >
              {incoming ? 'arrivés' : 'sortis'}
            </span>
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
      <p className="text-muted-foreground flex items-center gap-1 text-xs">
        {incoming ? (
          <ArrowDownIcon aria-hidden className="size-3.5" />
        ) : (
          <ArrowUpIcon aria-hidden className="size-3.5" />
        )}
        {incoming ? 'dans' : 'pris dans'}
        {incoming && free > 0 && (
          <span className="ml-auto tabular-nums">
            libre {formatWholeEuros(free)}
          </span>
        )}
      </p>
      <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pt-1 pb-1">
        {choices.map((id) => {
          const e = look(id)
          const on = parts.has(id)
          return (
            <li
              key={id}
              className="flex w-[3.4rem] shrink-0 flex-col items-center gap-1"
            >
              <button
                type="button"
                aria-pressed={on}
                aria-label={e.name}
                disabled={busy}
                onClick={() => toggle(id)}
                className={cn(
                  'focus-visible:ring-ring touch-hitbox relative rounded-full outline-none focus-visible:ring-2',
                  !on && 'opacity-45',
                )}
              >
                <EnvelopeAvatar
                  envelope={e}
                  size="md"
                  className={cn(
                    on && 'ring-2 ring-current ring-offset-2 ring-offset-card',
                  )}
                />
              </button>
              <span className="line-clamp-2 flex h-[2.5em] items-start justify-center text-center text-[0.6rem] leading-tight break-normal">
                {e.name}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => edit(id)}
                aria-label={`Montant pour ${e.name}`}
                className={cn(
                  'bg-accent/60 focus-visible:ring-ring flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[0.62rem] font-bold whitespace-nowrap tabular-nums outline-none focus-visible:ring-2',
                  editing === id && 'ring-primary ring-2',
                  !on && 'invisible',
                )}
              >
                {formatWholeEuros(parts.get(id) ?? 0)}
                <PencilIcon aria-hidden className="size-2.5 opacity-60" />
              </button>
            </li>
          )
        })}
      </ul>
      {editing !== null && (
        <div className="flex items-center gap-2">
          <EnvelopeAvatar envelope={look(editing)} size="sm" />
          <span className="min-w-0 flex-1 truncate text-sm">
            {look(editing).name}
          </span>
          <AmountField
            aria-label={`Montant pour ${look(editing).name}`}
            value={text}
            onValueChange={typed}
            groupClassName="w-32"
            autoFocus
          />
        </div>
      )}
      <Button
        className="w-full"
        loading={save.isPending}
        disabled={busy || total === 0}
        onClick={() => save.mutate()}
      >
        {total > 0 ? `Ranger ${formatWholeEuros(total)}` : 'Ranger'}
      </Button>
    </li>
  )
}
