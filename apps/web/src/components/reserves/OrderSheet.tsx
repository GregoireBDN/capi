import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { ReserveDto } from '#/api/types.gen'
import { EnvelopeAvatar } from '#/components/envelopes/EnvelopeAvatar'
import { EnvelopeSheet } from '#/components/envelopes/EnvelopeSheet'
import { RoundKey } from '#/components/envelopes/EstimateCard'
import { envelopeColor } from '#/components/envelopes/format'
import { envelopeErrorMessage } from '#/components/envelopes/queries'
import { afterReservesChanged, setReservesOrder } from './queries'

/**
 * « Ordre » (#996): which jar the plan fills first, ↑ / ↓ per row. The
 * reserves without a target stay last, without keys (never full).
 */
export function OrderSheet({
  open,
  onClose,
  reserves,
}: {
  open: boolean
  onClose: () => void
  reserves: readonly ReserveDto[]
}) {
  const queryClient = useQueryClient()
  const movable = reserves.filter((r) => r.targetCents !== null)
  const fixed = reserves.filter((r) => r.targetCents === null)
  const [order, setOrder] = useState<ReserveDto[]>([])
  useEffect(() => {
    if (open) setOrder(movable)
    // Only when it opens.
  }, [open])
  const save = useMutation({
    mutationFn: () => setReservesOrder(order.map((r) => r.envelopeId)),
    onSuccess: async () => {
      await afterReservesChanged(queryClient)
      toast.success('Ordre enregistré')
      onClose()
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })

  function swap(index: number, other: number) {
    setOrder((list) => {
      const next = [...list]
      ;[next[index], next[other]] = [next[other], next[index]]
      return next
    })
  }

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Ordre"
      actionLabel="Enregistrer"
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    >
      <ol className="space-y-2" aria-label="Ordre de remplissage">
        {order.map((reserve, index) => (
          <li
            key={reserve.envelopeId}
            className="glass-card flex items-center gap-3 rounded-2xl p-2 pl-3"
          >
            <span className="text-muted-foreground w-4 text-center text-sm font-semibold tabular-nums">
              {index + 1}
            </span>
            <EnvelopeAvatar envelope={reserve} />
            <span className="min-w-0 flex-1 truncate font-medium">
              {reserve.name}
            </span>
            <RoundKey
              label={`Monter ${reserve.name}`}
              tone="light"
              color={envelopeColor(reserve)}
              disabled={index === 0}
              onClick={() => swap(index, index - 1)}
            >
              <ChevronUpIcon />
            </RoundKey>
            <RoundKey
              label={`Descendre ${reserve.name}`}
              tone="light"
              color={envelopeColor(reserve)}
              disabled={index === order.length - 1}
              onClick={() => swap(index, index + 1)}
            >
              <ChevronDownIcon />
            </RoundKey>
          </li>
        ))}
        {fixed.map((reserve) => (
          <li
            key={reserve.envelopeId}
            className="flex items-center gap-3 rounded-2xl p-2 pl-3 opacity-60"
          >
            <span className="w-4" />
            <EnvelopeAvatar envelope={reserve} />
            <span className="min-w-0 flex-1 truncate font-medium">
              {reserve.name}
            </span>
          </li>
        ))}
      </ol>
    </EnvelopeSheet>
  )
}
