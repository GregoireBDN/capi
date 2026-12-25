import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { useState } from 'react'
import { PanelPage, Refused } from '#/crypto/PanelParts'
import { SaveDock } from '#/ui/KeyboardDock'
import { BigAmount, useSave } from './Forms'
import { saveCash } from './queries'

/**
 * « Liquidités » (#413): the money of a PEA or a compte-titres that is not
 * invested, as of today. The API dates it, so there is no day to choose.
 */
export function CashPanel({
  accountId,
  cashCents,
}: {
  accountId: string
  cashCents: number
}) {
  const [text, setText] = useState(() =>
    cashCents === 0 ? '' : centsToInput(cashCents),
  )
  const { busy, refusal, run } = useSave()
  const cents = text.trim() === '' ? 0 : parseAmountToCents(text)
  return (
    <>
      <PanelPage title="Liquidités" about="Pas investi aujourd’hui" foot={190}>
        <BigAmount
          label="Liquidités, pas investies aujourd’hui"
          value={text}
          onChange={setText}
          autoFocus
        />
      </PanelPage>
      <SaveDock
        onSave={() => {
          if (cents === null) return
          void run(
            () => saveCash(accountId, cents),
            `Liquidités : ${formatCents(cents)}`,
          )
        }}
        busy={busy}
        disabled={cents === null || cents < 0}
        above={<Refused text={refusal} />}
      />
    </>
  )
}
