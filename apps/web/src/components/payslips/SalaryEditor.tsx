import { Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { AmountField } from '#/components/amount/AmountField'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import {
  afterBudgetsChanged,
  removeBudget,
  saveBudget,
} from '#/components/budget/queries'
import { EnvelopeSheet } from '#/components/envelopes/EnvelopeSheet'
import { currentMonth } from '#/lib/calendar'
import { afterPayslipsChanged } from './queries'

/**
 * « Mon salaire » (#791): the amount from a month on, earlier months keep
 * theirs (a raise without a payslip). 0 € stops it. It is the planned income
 * of the « Salaire » category, which the budget and the forecast read.
 */
export function SalaryEditor({
  open,
  onOpenChange,
  categoryId,
  currentCents,
  initialCents,
  initialMonth,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryId: string
  currentCents: number
  /** A payslip's net paid, when it offers its amount. */
  initialCents?: number
  initialMonth?: string
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('')
  const [from, setFrom] = useState('')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(centsToInput(initialCents ?? currentCents))
    setFrom(initialMonth ?? currentMonth())
    setTried(false)
  }, [open, currentCents, initialCents, initialMonth])

  const cents = amount.trim() === '' ? 0 : parseEurosToCents(amount)
  const amountError = cents === null || cents < 0 ? 'Montant invalide.' : null
  const fromError = /^\d{4}-(0[1-9]|1[0-2])$/.test(from)
    ? null
    : 'Choisissez le mois.'

  const save = useMutation({
    mutationFn: async () => {
      if (cents === 0) await removeBudget(categoryId, from)
      else await saveBudget(categoryId, from, cents!)
    },
    onSuccess: async () => {
      await Promise.all([
        afterPayslipsChanged(queryClient),
        afterBudgetsChanged(queryClient),
      ])
      toast.success('Salaire enregistré')
      onOpenChange(false)
    },
    onError: () => toast.error('Impossible d’enregistrer le salaire.'),
  })

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Salaire prévu"
      actionLabel="Enregistrer"
      loading={save.isPending}
      disabled={save.isPending}
      onSubmit={() => {
        setTried(true)
        if (!amountError && !fromError) save.mutate()
      }}
    >
      <Field data-invalid={tried && !!amountError}>
        <FieldLabel htmlFor={`${id}-amount`}>Net payé par mois</FieldLabel>
        <AmountField
          id={`${id}-amount`}
          value={amount}
          placeholder="0"
          onValueChange={(typed) => setAmount(typed)}
        />
        {tried && amountError && <FieldError>{amountError}</FieldError>}
      </Field>
      <Field data-invalid={tried && !!fromError}>
        <FieldLabel htmlFor={`${id}-from`}>À partir de</FieldLabel>
        <Input
          id={`${id}-from`}
          type="month"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        {tried && fromError && <FieldError>{fromError}</FieldError>}
      </Field>
    </EnvelopeSheet>
  )
}
