import { shortName } from '@capi/shared/positions'
import {
  TRADE_WORDS,
  tradeBody,
  tradeDraft,
  tradeFigures,
} from '@capi/shared/trades'
import type { TradeDraft } from '@capi/shared/trades'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { HalfFormSheet } from '#/components/sheets'
import { HoldingCard, HoldingField } from '#/components/steps'
import { toast } from '#/lib/toast'
import type { TradePanel } from './panel'
import { afterPositionsChanged, tradeLine } from './queries'
import { titleBadge } from './TitleBadge'

/**
 * « Acheté » and « Vendu » (#1956): how many, the price of one, and what
 * there is after. The quantity, the average cost and the money not invested
 * follow on the API's side, as of today.
 */
export function TradeSheet({
  accountId,
  panel,
  onClose,
}: {
  accountId: string
  panel: TradePanel | null
  onClose: () => void
}) {
  // What is asked stays drawn while the panel closes.
  const [shown, setShown] = useState(panel)
  const [draft, setDraft] = useState<TradeDraft>()
  if (panel && panel !== shown) {
    setShown(panel)
    setDraft(undefined)
  }
  if (!shown) return null
  return (
    <TradeForm
      open={panel !== null}
      accountId={accountId}
      line={shown.line}
      draft={draft ?? tradeDraft(shown.on, shown.line)}
      onChange={setDraft}
      onClose={onClose}
    />
  )
}

function TradeForm({
  open,
  accountId,
  line,
  draft,
  onChange,
  onClose,
}: {
  open: boolean
  accountId: string
  line: PositionLineDto
  draft: TradeDraft
  onChange: (draft: TradeDraft) => void
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const words = TRADE_WORDS[draft.side]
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
      open={open}
      onClose={() => {
        save.reset()
        onClose()
      }}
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
        onChange={(quantity) => onChange({ ...draft, quantity })}
        failure={
          figures.refusal ?? (save.isError ? 'Pas enregistré, réessaie' : null)
        }
      >
        <HoldingField
          label={words.price}
          unit="€"
          placeholder="0,00"
          value={draft.price}
          onChange={(price) => onChange({ ...draft, price })}
        />
      </HoldingCard>
    </HalfFormSheet>
  )
}
