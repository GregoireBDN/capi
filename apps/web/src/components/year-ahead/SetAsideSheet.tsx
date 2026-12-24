import { Field, FieldError, FieldLabel } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { EnvelopeSummaryDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import {
  AccountChoice,
  afterEnvelopesChanged,
  createEnvelope,
  envelopeErrorMessage,
  EnvelopeSheet,
  moveEnvelopeMoney,
  removeEnvelope,
  useFreeByAccount,
} from '#/components/envelopes'
import { addMonths } from '@capi/shared/days'
import type { YearAhead } from '@capi/shared/year-ahead'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { YEAR_ENVELOPE } from '@capi/shared/set-aside'
import type { SetAsidePlan } from '@capi/shared/set-aside'

const UNDO_TOAST_MS = 8_000

/** The last day of a month (`2027-12` → `2027-12-31`). */
function lastDayOf(month: string): string {
  return addMonths(`${month.slice(0, 4)}-01-31`, Number(month.slice(5)) - 1)
}

/**
 * Puts the money in « Grosses échéances » and returns how to take it back:
 * the envelope is created with the year as its target the first time, then
 * topped up from the account's « libre ».
 */
async function setAside({
  envelope,
  year,
  accountId,
  amountCents,
}: {
  envelope: EnvelopeSummaryDto | null
  year: YearAhead
  accountId: string
  amountCents: number
}): Promise<() => Promise<unknown>> {
  if (!envelope) {
    const created = await createEnvelope({
      ...YEAR_ENVELOPE,
      targetCents: year.totalCents,
      dueDate: lastDayOf(year.months[year.months.length - 1].month),
      start: [{ accountId, amountCents }],
    })
    return () => removeEnvelope(created.id)
  }
  await moveEnvelopeMoney({
    accountId,
    fromEnvelopeId: null,
    toEnvelopeId: envelope.id,
    amountCents,
  })
  return () =>
    moveEnvelopeMoney({
      accountId,
      fromEnvelopeId: envelope.id,
      toEnvelopeId: null,
      amountCents,
    })
}

/**
 * « Mettre de côté »'s panel: the amount to add now, already typed, on the
 * account with the most « libre »; « Annuler » in the toast undoes it.
 */
export function SetAsideSheet({
  open,
  onOpenChange,
  year,
  plan,
  envelope,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  year: YearAhead
  plan: SetAsidePlan
  envelope: EnvelopeSummaryDto | null
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const { accounts, ready } = useFreeByAccount(open)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  useEffect(() => {
    if (!open) return
    setChosenId(null)
    setTyped(null)
    setTried(false)
  }, [open])

  const best = ready
    ? [...accounts].sort((a, b) => b.cents - a.cents).at(0)
    : undefined
  const account = accounts.find((a) => a.accountId === chosenId) ?? best
  const available = account?.cents ?? 0
  // Until something is typed: the plan's amount, or all the account has.
  const amount =
    typed ??
    (available > 0 ? centsToInput(Math.min(plan.nowCents, available)) : '')
  const cents = parseEurosToCents(amount)
  const error = amountError(cents, available)

  const save = useMutation({
    mutationFn: () =>
      setAside({
        envelope,
        year,
        accountId: account!.accountId,
        amountCents: cents!,
      }),
    onSuccess: async (undo) => {
      onOpenChange(false)
      await afterEnvelopesChanged(queryClient)
      let undone = false
      toast.success(`${formatCents(cents!)} de côté`, {
        duration: UNDO_TOAST_MS,
        action: {
          label: 'Annuler',
          onClick: () => {
            if (undone) return
            undone = true
            void undo()
              .then(() => afterEnvelopesChanged(queryClient))
              .catch((e: unknown) => toast.error(envelopeErrorMessage(e)))
          },
        },
      })
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Mettre de côté"
      description={
        plan.nowCents > plan.monthlyCents
          ? `${formatWholeEuros(plan.nowCents)} maintenant, puis ${formatWholeEuros(plan.monthlyCents)} par mois.`
          : 'Pris sur le « libre ». Le solde ne change pas.'
      }
      actionLabel="Mettre de côté"
      loading={save.isPending}
      disabled={!ready}
      onSubmit={() => {
        setTried(true)
        if (!error) save.mutate()
      }}
    >
      <AccountChoice
        accounts={accounts}
        value={account?.accountId ?? null}
        onChange={setChosenId}
      />
      <Field data-invalid={tried && error !== null}>
        <FieldLabel htmlFor={`${id}-amount`}>Montant</FieldLabel>
        <AmountField
          id={`${id}-amount`}
          value={amount}
          placeholder="0"
          onValueChange={(next) => setTyped(next)}
        />
        {tried && error && <FieldError>{error}</FieldError>}
      </Field>
    </EnvelopeSheet>
  )
}

function amountError(cents: number | null, available: number): string | null {
  if (available <= 0) return 'Aucun compte n’a de « libre ».'
  if (cents === null || cents <= 0) return 'Indiquez un montant.'
  return cents > available ? `Au plus ${formatCents(available)}.` : null
}
