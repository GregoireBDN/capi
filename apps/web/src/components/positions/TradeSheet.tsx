import { shortName } from '@capi/shared/positions'
import {
  TRADE_WORDS,
  tradeBody,
  tradeDraft,
  tradeFigures,
} from '@capi/shared/trades'
import type { TradeSide } from '@capi/shared/trades'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { HalfFormSheet } from '#/components/sheets'
import { HoldingCard, HoldingField } from '#/components/steps'
import { toast } from '#/lib/toast'
import { afterPositionsChanged, tradeLine } from './queries'
import { titleBadge } from './TitleBadge'

/**
 * « Acheté » and « Vendu » (#1956), a page of the title's panel: how many,
 * the price of one, and what there is after. The quantity, the average cost
 * and the money not invested follow on the API's side, as of today.
 */
export function TradeSheet({
  accountId,
  line,
  side,
  onClose,
}: {
  accountId: string
  line: PositionLineDto
  side: TradeSide
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(() => tradeDraft(side, line))
  const words = TRADE_WORDS[side]
  const name = shortName(line.name)
  const figures = tradeFigures(draft, line.quantity)
  const save = useMutation({
    mutationFn: () =>
      tradeLine(accountId, line.isin, tradeBody(draft, line.quantity)),
    onSuccess: async () => {
      toast.success(`${words.name} · ${name}`)
      onClose()
      await afterPositionsChanged(queryClient)
    },
  })
  return (
    <HalfFormSheet
      open
      onClose={onClose}
      title={words.name}
      card
      description="Compté à partir d’aujourd’hui."
      loading={save.isPending}
      disabled={!figures.ready}
      onSubmit={() => save.mutate()}
    >
      <HoldingCard
        badge={titleBadge(line)}
        name={name}
        detail={words.name}
        worthLabel="En tout"
        worthCents={figures.totalCents}
        note={figures.after}
        value={draft.quantity}
        onChange={(quantity) => setDraft({ ...draft, quantity })}
        failure={
          figures.refusal ?? (save.isError ? 'Pas enregistré, réessaie' : null)
        }
      >
        <HoldingField
          label={words.price}
          unit="€"
          placeholder="0,00"
          value={draft.price}
          onChange={(price) => setDraft({ ...draft, price })}
        />
      </HoldingCard>
    </HalfFormSheet>
  )
}
