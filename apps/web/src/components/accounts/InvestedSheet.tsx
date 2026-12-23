import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type {
  AccountDto,
  AccountPerformanceDto,
  InvestedBaseDto,
} from '#/api/types.gen'
import { centsToInput, parseAmountToCents } from '#/components/amount'
import { afterHoldingsChanged } from '#/components/crypto'
import { todayInParis } from '#/components/dates'
import { AmountDateSheet } from '#/components/sheets'
import {
  accountErrorMessage,
  investedBaseOf,
  investedSourceText,
  clearInvestedBase,
  setInvestedBase,
} from '#/components/account-core'

/** The latest value's day, when it is not today: the day a statement gives. */
function latestValueDay(valueDate: string | null, today: string) {
  return valueDate && valueDate < today ? valueDate : null
}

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
 * « Renseigner / Modifier le montant investi » (#360), from the account's
 * summary: the amount and the day it was right, the latest value's by
 * default. Saved as the account's invested base: what is linked to the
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
  performance: Pick<
    AccountPerformanceDto,
    | 'contributionsCents'
    | 'contributionsDate'
    | 'contributionsSource'
    | 'investedBase'
    | 'linkedTransfersCount'
    | 'unknownCostCount'
    | 'valueDate'
  >
}) {
  const today = todayInParis()
  const current = investedBaseOf(account)
  const source = investedSourceText(account, performance)
  const [amount, setAmount] = useState('')
  const [on, setOn] = useState(today)

  // Each opening starts over from what is known.
  useEffect(() => {
    if (!open) return
    const known = current?.amountCents ?? performance.contributionsCents
    setAmount(known === null ? '' : centsToInput(known))
    setOn(current?.on ?? latestValueDay(performance.valueDate, today) ?? today)
    // Only when it opens.
  }, [open])

  const cents = parseAmountToCents(amount)
  const save = useSaveInvested(account, () => onOpenChange(false))

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={
        current
          ? 'Modifier le montant investi'
          : 'Renseigner le montant investi'
      }
      description="Le total versé moins les retraits, au jour choisi. Les virements liés ensuite s’y ajoutent."
      // What the summary no longer says (#413): where it comes from now.
      note={
        source &&
        `Aujourd’hui : ${source.charAt(0).toLowerCase()}${source.slice(1)}`
      }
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
