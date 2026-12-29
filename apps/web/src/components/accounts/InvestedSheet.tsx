import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type {
  AccountDto,
  AccountPerformanceDto,
  InvestedBaseDto,
} from '#/api/types.gen'
import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { afterHoldingsChanged } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { investedSourceText, investedStart } from '@capi/shared/invested'
import type { InvestedFigures } from '@capi/shared/invested'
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
      toast.success(
        base ? 'Montant investi enregistré' : 'Montant investi retiré',
        { action: { label: 'Annuler', onClick: undo } },
      )
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })
}

/**
 * « Montant investi » (#360), from the account's summary: the amount and the
 * day it was right, the latest value's by default, and where the amount known
 * comes from. Saved as the account's invested base: what is linked to the
 * account after that day adds on top. A PEA, a compte-titres, a life
 * insurance or employee savings only: a crypto account's cost follows its
 * coins (#373).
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
  performance: InvestedFigures & Pick<AccountPerformanceDto, 'valueDate'>
}) {
  const today = currentDay()
  const current = investedBaseOf(account)
  const source = investedSourceText(account, performance)
  const [amount, setAmount] = useState('')
  const [on, setOn] = useState(today)

  // Each opening starts over from what is known.
  useEffect(() => {
    if (!open) return
    const start = investedStart(account, performance, today)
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
      description={
        source ??
        'Le total versé moins les retraits, au jour choisi. Les virements liés ensuite s’y ajoutent.'
      }
      about={source !== null}
      amount={{
        label: 'Versements moins retraits',
        value: amount,
        onChange: setAmount,
        error:
          amount.trim() !== '' && cents === null
            ? 'Montant invalide.'
            : undefined,
      }}
      day={{ label: 'Investi au', value: on, onChange: setOn }}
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
