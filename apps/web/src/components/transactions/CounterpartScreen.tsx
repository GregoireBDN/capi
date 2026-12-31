import { cn, SETTING_GROUP_CLASS, SETTING_ROW_CLASS } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { counterpartLabel } from '@capi/shared/transaction-labels'
import { accountsQuery } from '#/lib/queries'

/**
 * The owner's other account a transfer goes to or comes from (#296): every
 * open account but the transaction's own, then « Aucun ».
 */
export function CounterpartScreen({
  item,
  value,
  onPick,
}: {
  item: Pick<TransactionDto, 'accountId' | 'amountCents'>
  value: string | null
  onPick: (accountId: string | null) => void
}) {
  const accounts = useQuery(accountsQuery)
  const others = (accounts.data ?? []).filter(
    (account: AccountDto) => account.id !== item.accountId,
  )
  const options: { id: string | null; name: string }[] = [
    ...others.map((account) => ({ id: account.id, name: account.name })),
    { id: null, name: 'Aucun' },
  ]
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">
        {item.amountCents < 0
          ? 'Le compte où cet argent est allé.'
          : 'Le compte d’où vient cet argent.'}{' '}
        Un virement vers un placement compte dans son montant investi.
      </p>
      {accounts.isPending ? (
        <p className="text-muted-foreground text-sm">Chargement…</p>
      ) : (
        <div
          role="radiogroup"
          aria-label={counterpartLabel(item)}
          className={SETTING_GROUP_CLASS}
        >
          {options.map((option) => {
            const current = option.id === value
            return (
              <button
                key={option.id ?? 'none'}
                type="button"
                role="radio"
                aria-checked={current}
                onClick={() => onPick(option.id)}
                className={cn(SETTING_ROW_CLASS, 'justify-between')}
              >
                <span className="min-w-0 truncate py-2">{option.name}</span>
                {current && (
                  <CheckIcon
                    className="size-[0.8rem] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
