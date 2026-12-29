import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PiggyBankIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { EnvelopeSummaryDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  accountChoices,
  afterEnvelopesChanged,
  createEnvelope,
  envelopeBadge,
  envelopeErrorMessage,
  moveEnvelopeMoney,
  removeEnvelope,
  useFreeByAccount,
} from '#/components/envelopes'
import { MoneySheet } from '#/components/sheets'
import { likelySource, moveError, nothingToTake } from '@capi/shared/envelopes'
import { yearFacts } from '@capi/shared/panel-facts'
import type { YearAhead } from '@capi/shared/year-ahead'
import { formatCents } from '@capi/shared/money'
import { YEAR_ENVELOPE, yearDueDate } from '@capi/shared/set-aside'
import type { SetAsidePlan } from '@capi/shared/set-aside'

const UNDO_TOAST_MS = 8_000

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
      dueDate: yearDueDate(year),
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
 * account with the most money outside its envelopes, on the envelope's card
 * (#1632); « Annuler » in the toast undoes it.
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
  const queryClient = useQueryClient()
  const { accounts, ready } = useFreeByAccount(open)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setChosenId(null)
    setTyped(null)
  }, [open])

  const best = ready ? likelySource(accounts) : undefined
  const account = accounts.find((a) => a.accountId === chosenId) ?? best
  const available = account?.cents ?? 0
  // Until something is typed: the plan's amount, or all the account has.
  const amount =
    typed ??
    (available > 0 ? centsToInput(Math.min(plan.nowCents, available)) : '')
  const cents = parseEurosToCents(amount)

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
    <MoneySheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Mettre de côté"
      description="Pour les grosses échéances de l’année. Le solde du compte ne change pas."
      badge={envelopeBadge(envelope ?? YEAR_ENVELOPE)}
      name={envelope?.name ?? YEAR_ENVELOPE.name}
      facts={yearFacts(year, plan)}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setTyped,
        before: '+',
        error: ready ? (nothingToTake(true, account) ?? undefined) : undefined,
        most: { cents: account ? available : null, where: account?.name },
      }}
      lists={
        accounts.length > 0
          ? [
              {
                label: 'Compte',
                value: account?.accountId ?? null,
                onChange: setChosenId,
                choices: accountChoices(accounts, 'disponibles'),
              },
            ]
          : []
      }
      main={{ icon: PiggyBankIcon, label: 'Mettre de côté' }}
      loading={save.isPending}
      disabled={!ready || moveError(true, account, cents) !== null}
      onSubmit={() => save.mutate()}
    />
  )
}
