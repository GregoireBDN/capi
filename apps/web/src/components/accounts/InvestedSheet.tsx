import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  AccountDto,
  AccountPerformanceDto,
  InvestedBaseDto,
} from '#/api/types.gen'
import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { afterHoldingsChanged } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { investedStart } from '@capi/shared/invested'
import { investedFacts } from '@capi/shared/panel-facts'
import { accountBadge } from '#/components/shared'
import { AmountDateSheet } from '#/components/sheets'
import {
  accountErrorMessage,
  investedBaseOf,
  clearInvestedBase,
  setInvestedBase,
} from '#/components/account-core'

/** Saves or removes (null) the invested base, « Annuler » putting it back. */
function useSaveInvested(account: AccountDto, onSaved: () => void) {
  const queryClient = useQueryClient()
  const current = investedBaseOf(account)
  const write = (base: InvestedBaseDto | null) =>
    base ? setInvestedBase(account.id, base) : clearInvestedBase(account.id)
  const undo = () =>
    void write(current)
      .then(() => afterHoldingsChanged(queryClient))
      .catch((error: unknown) => toast.error(accountErrorMessage(error)))
  return useMutation({
    mutationFn: write,
    onSuccess: async (_figures, base) => {
      onSaved()
      toast.success(base ? 'Montant enregistré' : 'Montant retiré', {
        action: { label: 'Annuler', onClick: undo },
      })
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })
}

/**
 * « Montant investi » (#360), from the account's summary: the amount and the
 * day it was right (« Versé jusqu’au »), the latest value's by default, with
 * what it leaves gained (#1634). Saved as the account's invested base: the
 * transfers to the account after that day add on top. A PEA, a
 * compte-titres, a life insurance or employee savings only: a crypto
 * account's cost follows its coins (#373).
 */
export function InvestedSheet({
  open,
  onOpenChange,
  account,
  performance,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: AccountDto
  performance: Pick<
    AccountPerformanceDto,
    'valueCents' | 'valueDate' | 'contributionsCents' | 'linkedTransfersCount'
  >
}) {
  const today = currentDay()
  const current = investedBaseOf(account)
  const start = investedStart(account, performance, today)
  const [amount, setAmount] = useState('')
  const [on, setOn] = useState(today)

  // Each opening starts over from what is known.
  useEffect(() => {
    if (!open) return
    setAmount(start.amountCents === null ? '' : centsToInput(start.amountCents))
    setOn(start.on)
    // Only when it opens.
  }, [open])

  const cents = parseAmountToCents(amount)
  const save = useSaveInvested(account, () => onOpenChange(false))

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Montant investi"
      description="Le total versé moins les retraits, au jour choisi. Ce qui est viré ensuite s’y ajoute."
      badge={accountBadge(account.type)}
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
        error:
          amount.trim() !== '' && cents === null
            ? 'Montant invalide.'
            : undefined,
      }}
      day={{ label: 'Versé jusqu’au', value: on, onChange: setOn }}
      today={today}
      disabled={cents === null}
      loading={save.isPending}
      second={
        current
          ? {
              icon: Trash2Icon,
              label: 'Retirer',
              name: 'Retirer le montant investi',
              variant: 'danger',
              onClick: () => save.mutate(null),
            }
          : undefined
      }
      onSubmit={() => save.mutate({ amountCents: cents!, on })}
    />
  )
}
