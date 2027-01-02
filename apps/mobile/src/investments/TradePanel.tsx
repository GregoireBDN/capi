import { shortName } from '@capi/shared/positions'
import {
  TRADE_WORDS,
  tradeBody,
  tradeDraft,
  tradeFigures,
} from '@capi/shared/trades'
import type { TradeSide } from '@capi/shared/trades'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { MoneyPage } from '#/amount/MoneyPage'
import { HoldingCard, HoldingField } from '#/steps/HoldingAmount'
import { BlueContext } from '#/steps/ink'
import { SaveDock } from '#/ui/KeyboardDock'
import { Refused } from '#/ui/PanelParts'
import { tradeLine } from './queries'
import { titleBadge } from './TitleBadge'
import { useSave } from './use-save'

/** The room the key takes at the panel's foot. */
const FOOT = 190

/**
 * « Acheté » and « Vendu » (#1956), the same as the web: how many, the
 * price of one, and what there is after. The quantity, the average cost and
 * the money not invested follow on the API's side, as of today.
 */
export function TradeForm({
  accountId,
  line,
  side,
  onBack,
}: {
  accountId: string
  line: PositionLineDto
  side: TradeSide
  /** Back to the title, by ‹ or once saved. */
  onBack: () => void
}) {
  const [draft, setDraft] = useState(() => tradeDraft(side, line))
  const { busy, refusal, run } = useSave(onBack)
  const words = TRADE_WORDS[side]
  const name = shortName(line.name)
  const figures = tradeFigures(draft, line.quantity)
  return (
    // The page is the panel's, never the welcome's blue.
    <BlueContext value={false}>
      <MoneyPage foot={FOOT}>
        <HoldingCard
          badge={titleBadge(line)}
          name={name}
          onBack={onBack}
          detail={words.name}
          worthLabel="En tout"
          worthCents={figures.totalCents}
          note={figures.after}
          value={draft.quantity}
          onChange={(quantity) => setDraft({ ...draft, quantity })}
        >
          <HoldingField
            label={words.price}
            unit="€"
            value={draft.price}
            onChange={(price) => setDraft({ ...draft, price })}
          />
        </HoldingCard>
      </MoneyPage>
      <SaveDock
        label="Enregistrer"
        onSave={() =>
          void run(
            () =>
              tradeLine(accountId, line.isin, tradeBody(draft, line.quantity)),
            `${words.name} · ${name}`,
          )
        }
        busy={busy}
        disabled={!figures.ready}
        above={<Refused text={figures.refusal ?? refusal} />}
      />
    </BlueContext>
  )
}
