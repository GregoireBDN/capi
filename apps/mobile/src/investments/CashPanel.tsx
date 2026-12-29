import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { placedFacts } from '@capi/shared/panel-facts'
import { useState } from 'react'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type { AccountDto, PositionsDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { saveCash } from './queries'
import { useSave } from './use-save'

/**
 * « Liquidités » (#413): the money of a PEA or a compte-titres that is not
 * invested, as of today. The API dates it, so there is no day to choose.
 */
export function CashPanel({
  account,
  positions,
}: {
  account: AccountDto
  positions: Pick<PositionsDto, 'cashCents' | 'lines'>
}) {
  const theme = useTheme()
  const { cashCents, lines } = positions
  const [text, setText] = useState(() =>
    cashCents === 0 ? '' : centsToInput(cashCents),
  )
  const { busy, refusal, run } = useSave()
  const cents = text.trim() === '' ? 0 : parseAmountToCents(text)
  return (
    <MoneyForm
      badge={accountBadge(account.type, theme)}
      name={account.name}
      gesture="Pas encore placé"
      facts={placedFacts(lines)}
      amount={{
        label: 'Liquidités, pas investies aujourd’hui',
        value: text,
        onChange: setText,
        autoFocus: true,
      }}
      today={currentDay()}
      refusal={refusal}
      save={{
        busy,
        disabled: cents === null || cents < 0,
        onSave: () => {
          if (cents === null) return
          void run(
            () => saveCash(account.id, cents),
            `Liquidités : ${formatCents(cents)}`,
          )
        },
      }}
    />
  )
}
