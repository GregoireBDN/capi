import { Button, SplitBar } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { EnvelopeOfferDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { formatWholeEuros } from '@capi/shared/money'
import {
  centsText,
  firstParts,
  offerAmount,
  offerChoices,
  partLimit,
  partShares,
  partsTotal,
  toggledPart,
  typedPart,
} from '@capi/shared/offers'
import type { OfferKind } from '@capi/shared/offers'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import { shadeColor, FREE_COLOR } from './colors'
import {
  afterEnvelopesChanged,
  applySplit,
  attachToEnvelope,
  dismissOffer,
  envelopeErrorMessage,
} from './queries'

export interface OfferEnvelope {
  id: string
  name: string
  icon: string | null
}

/** Discs shown before « +N »: two rows of four. */
const SHOWN_DISCS = 7

/** « 28 nov. »: the calendar day, never shifted. */
export const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/**
 * One « À ranger » item (#996, the owner's « Z · Choisir, ajuster,
 * Ranger », few words: his ask): the signed amount with « 28 nov. · Livret
 * A », one bar split in shades of blue (pale = stays free),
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
  const item = { kind, offer }
  const amount = offerAmount(offer)
  const incoming = kind === 'saving'
  const choices = offerChoices(
    item,
    envelopes.map((e) => e.id),
  )
  const [parts, setParts] = useState(() => firstParts(item))
  const [all, setAll] = useState(false)
  const shown =
    all || choices.length <= SHOWN_DISCS + 1
      ? choices
      : choices.slice(0, SHOWN_DISCS)
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState('')
  const total = partsTotal(parts)
  const look = (id: string) =>
    envelopes.find((e) => e.id === id) ?? {
      id,
      name: offer.envelopes.find((e) => e.envelopeId === id)?.name ?? '',
      icon: null,
    }
  const limit = (id: string) => partLimit(item, parts, id)

  const done = {
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Rangé')
    },
    onError: (e: unknown) => toast.error(envelopeErrorMessage(e)),
  }
  const save = useMutation({
    mutationFn: async () => {
      const shares = partShares(parts)
      if (incoming) return applySplit(t.transactionId, { shares })
      const [{ envelopeId, amountCents }] = shares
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
    if (parts.has(id)) setEditing(null)
    setParts(toggledPart(item, parts, id))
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
    setParts(typedPart(item, parts, { id: editing, cents }))
  }

  const segments = [...parts].filter(([, c]) => c > 0)
  /** The colour of its part of the bar; none while it has none. */
  const shade = (id: string) => {
    const place = segments.findIndex(([part]) => part === id)
    return place < 0 ? undefined : shadeColor(place)
  }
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
          ...segments.map(([id, c], place) => ({
            key: id,
            value: c,
            color: shadeColor(place),
          })),
          // What is not given to an envelope yet: « libre », pale.
          {
            key: 'free',
            value: amount - segments.reduce((sum, [, c]) => sum + c, 0),
            color: FREE_COLOR,
            fill: 'pale' as const,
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
                  solid={shade(id)}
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
