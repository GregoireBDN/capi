import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { investedBaseOf, investedStart } from '@capi/shared/invested'
import { investedFacts } from '@capi/shared/panel-facts'
import { useState } from 'react'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { saveInvestedBase } from './queries'
import { useSave } from './use-save'

/**
 * What the owner invested in the account up to a day (#360, #1279): the
 * amount and its day « Versé jusqu’au » (the base's, else the latest value's,
 * else today), with what it leaves gained (#1634), « Retirer » when there is
 * a base. Saved as the invested base, with « Annuler » in its toast.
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
  const theme = useTheme()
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
    <MoneyForm
      badge={accountBadge(account.type, theme)}
      name={account.name}
      gesture="Montant investi"
      facts={investedFacts(account.type, performance, {
        start,
        typed: { cents, on },
      })}
      amount={{
        label: 'Versements moins retraits',
        value: amount,
        onChange: setAmount,
        autoFocus: start.amountCents === null,
      }}
      day={{ label: 'Versé jusqu’au', value: on, onChange: setOn }}
      today={today}
      refusal={refusal}
      save={{
        busy,
        disabled: cents === null || cents < 0,
        onSave: () => {
          if (cents === null) return
          void run(
            () => saveInvestedBase(account.id, { amountCents: cents, on }),
            'Montant enregistré',
            undo,
          )
        },
        deleteLabel: 'Retirer',
        onDelete: current
          ? () =>
              void run(
                () => saveInvestedBase(account.id, null),
                'Montant retiré',
                undo,
              )
          : undefined,
      }}
    />
  )
}
