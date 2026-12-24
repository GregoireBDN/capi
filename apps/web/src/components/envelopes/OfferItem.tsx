import { Button, SplitBar } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { formatWholeEuros } from '@capi/shared/money'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import { envelopeColor, FREE_COLOR } from './colors'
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

/** Discs shown before « +N »: two rows of four. */
const SHOWN_DISCS = 7

/**
 * Money out comes from one envelope: the first that holds it all, else the
 * one that holds the most (the owner can change it).
 */
function outOf(offer: EnvelopeOfferDto, amount: number): Map<string, number> {
  const choices = offer.envelopes
  if (choices.length === 0) return new Map()
  const best =
    choices.find((e) => e.amountCents >= amount) ??
    choices.reduce((a, b) => (b.amountCents > a.amountCents ? b : a))
  return new Map([[best.envelopeId, Math.min(best.amountCents, amount)]])
}

/** « 28 nov. »: the calendar day, never shifted. */
export const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** Cents as the amount field shows them (« 120 », « 12,5 »). */
function centsText(cents: number) {
  return cents % 100 === 0
    ? String(cents / 100)
    : (cents / 100).toFixed(2).replace('.', ',')
}

/**
 * One « À ranger » item (#996, the owner's « Z · Choisir, ajuster,
 * Ranger », few words: his ask): the signed amount with « 28 nov. · Livret
 * A », one bar split in the envelopes' colours (hatched = stays free),
 * the envelopes as discs with their amount under the chosen ones. Money in
 * is split among any active envelopes (the account's key first); money out
 * came from one envelope (an operation is attached to one only), the
 * likeliest preselected. Discs wrap four to a row, never scroll sideways
 * (his ask), « +N » past two rows. A tap on
 * a disc chooses it, on its amount opens the field; « Ranger » saves, ✕
 * dismisses.
 */
export function OfferItem({
  kind,
  offer,
  where,
  envelopes,
  bare = false,
}: {
  kind: OfferKind
  offer: EnvelopeOfferDto
  where: string
  envelopes: readonly OfferEnvelope[]
  /** In its sheet (#1095): the sheet's title says the amount and date. */
  bare?: boolean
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
      : outOf(offer, amount),
  )
  const [all, setAll] = useState(false)
  const shown =
    all || choices.length <= SHOWN_DISCS + 1
      ? choices
      : choices.slice(0, SHOWN_DISCS)
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState('')
  const total = [...parts.values()].reduce((s, c) => s + c, 0)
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

  const segments = [...parts].filter(([, c]) => c > 0)
  return (
    <li className="space-y-3">
      <p
        className={cn(
          'flex flex-wrap items-baseline gap-x-2',
          bare && 'sr-only',
        )}
      >
        <span className="text-xl font-bold whitespace-nowrap tabular-nums">
          {incoming ? '+' : '−'}
          {formatWholeEuros(amount)}
        </span>
        <span className="text-muted-foreground text-xs">
          {DAY_MONTH.format(new Date(`${t.bookingDate}T00:00:00Z`))} · {where}
        </span>
      </p>
      <SplitBar
        label={segments
          .map(([id, c]) => `${look(id).name} ${formatWholeEuros(c)}`)
          .join(', ')}
        className="h-2.5"
        parts={[
          ...segments.map(([id, c]) => ({
            key: id,
            value: c,
            color: envelopeColor(look(id)),
          })),
          // What is not given to an envelope yet: « libre », hatched.
          {
            key: 'free',
            value: amount - segments.reduce((sum, [, c]) => sum + c, 0),
            color: FREE_COLOR,
            fill: 'hatch' as const,
          },
        ]}
      />
      <ul className="grid grid-cols-4 justify-items-center gap-y-2 pt-1">
        {shown.map((id) => {
          const e = look(id)
          const on = parts.has(id)
          return (
            <li
              key={id}
              className="flex w-11 shrink-0 flex-col items-center gap-1.5"
            >
              <button
                type="button"
                aria-pressed={on}
                aria-label={e.name}
                title={e.name}
                disabled={busy}
                onClick={() => toggle(id)}
                className={cn(
                  'focus-visible:ring-ring touch-hitbox relative rounded-full outline-none focus-visible:ring-2',
                  !on && 'opacity-40',
                )}
              >
                <EnvelopeAvatar
                  envelope={e}
                  size="md"
                  className={cn(
                    on && 'ring-offset-card ring-2 ring-current ring-offset-2',
                  )}
                />
              </button>
              <button
                type="button"
                disabled={busy || !on}
                onClick={() => edit(id)}
                aria-label={`Montant pour ${e.name}`}
                className={cn(
                  'focus-visible:ring-ring grid min-h-8 min-w-8 place-items-center rounded-md px-0.5 text-[0.62rem] font-bold whitespace-nowrap tabular-nums underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-2',
                  editing === id && 'text-primary',
                  !on && 'invisible',
                )}
              >
                {formatWholeEuros(parts.get(id) ?? 0)}
              </button>
            </li>
          )
        })}
        {shown.length < choices.length && (
          <li className="flex w-11 flex-col items-center">
            <button
              type="button"
              onClick={() => setAll(true)}
              aria-label={`Voir les ${choices.length - shown.length} autres`}
              className="track-surface text-muted-foreground focus-visible:ring-ring touch-hitbox relative grid size-9 place-items-center rounded-full text-xs font-bold tabular-nums outline-none focus-visible:ring-2"
            >
              +{choices.length - shown.length}
            </button>
          </li>
        )}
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
      <div className="flex gap-2">
        <Button
          className="flex-1"
          loading={save.isPending}
          disabled={busy || total === 0}
          onClick={() => save.mutate()}
        >
          {total > 0 ? `Ranger ${formatWholeEuros(total)}` : 'Ranger'}
        </Button>
        <button
          type="button"
          aria-label="Non, laisser"
          disabled={busy}
          onClick={() => dismiss.mutate()}
          className="track-surface text-muted-foreground focus-visible:ring-ring touch-hitbox relative grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-50"
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      </div>
    </li>
  )
}
