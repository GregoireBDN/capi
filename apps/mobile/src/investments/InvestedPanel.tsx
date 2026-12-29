import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import {
  investedBaseOf,
  investedSourceText,
  investedStart,
} from '@capi/shared/invested'
import { useState } from 'react'
import { WeekCard } from '#/add/WeekCard'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { Named, PanelPage, Refused } from '#/crypto/PanelParts'
import { SaveDock } from '#/ui/KeyboardDock'
import { BigAmount, useSave } from './Forms'
import { saveInvestedBase } from './queries'

/**
 * What the owner invested in the account up to a day (#360, #1279): the
 * amount and its day « Investi au » (the base's, else the latest value's,
 * else today) on one page, « Retirer » when there is a base. Where the
 * amount shown comes from is said here, not on the account's page. Saved
 * as the invested base, with « Annuler » in its toast.
 */
export function InvestedPanel({
  account,
  performance,
  today,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  today: string
}) {
  const current = investedBaseOf(account)
  const [start] = useState(() => investedStart(account, performance, today))
  const [amount, setAmount] = useState(
    start.amountCents === null ? '' : centsToInput(start.amountCents),
  )
  const [on, setOn] = useState(start.on)
  const { busy, refusal, run } = useSave()
  const cents = parseAmountToCents(amount)
  const undo = () => saveInvestedBase(account.id, current)
  return (
    <>
      <PanelPage
        title="Montant investi"
        about={investedSourceText(account, performance) ?? undefined}
        foot={current ? 250 : 190}
      >
        <BigAmount
          label="Versements moins retraits"
          value={amount}
          onChange={setAmount}
          autoFocus={start.amountCents === null}
        />
        <Named name="Investi au">
          <WeekCard value={on} today={today} onChange={setOn} />
        </Named>
      </PanelPage>
      <SaveDock
        onSave={() => {
          if (cents === null) return
          void run(
            () => saveInvestedBase(account.id, { amountCents: cents, on }),
            'Montant investi enregistré',
            undo,
          )
        }}
        busy={busy}
        disabled={cents === null || cents < 0}
        above={<Refused text={refusal} />}
        deleteLabel="Retirer"
        onDelete={
          current
            ? () =>
                void run(
                  () => saveInvestedBase(account.id, null),
                  'Montant investi retiré',
                  undo,
                )
            : undefined
        }
      />
    </>
  )
}
