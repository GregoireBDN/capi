import { Button, Field, FieldLabel } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { ReservesDto } from '#/api/types.gen'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  centsToInput,
  parseEurosToCents,
} from '#/components/amount'
import {
  EnvelopeSheet,
  RoundKey,
  envelopeErrorMessage,
} from '#/components/envelopes'
import { FormSheetMoreActions } from '#/components/sheets'
import { saveTarget } from '#/components/savings'
import { formatWholeEuros } from '#/lib/money'
import { afterReservesChanged } from './queries'

const STEP_CENTS = 50_00
const KEY_COLOR = 'var(--primary)'

/**
 * « Chaque mois » (#996, #1075): what the plan puts aside each month, − / +
 * by 50 €; « Comme le mois dernier » clears the owner's amount, the plan
 * then follows what was moved to savings in the last complete month.
 */
export function MonthlySheet({
  open,
  onClose,
  plan,
}: {
  open: boolean
  onClose: () => void
  plan: ReservesDto
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('')
  useEffect(() => {
    if (open) setAmount(centsToInput(Math.max(plan.monthlyCents ?? 0, 0)))
  }, [open, plan.monthlyCents])
  const cents = parseEurosToCents(amount)
  const save = useMutation({
    mutationFn: (value: number | null) => saveTarget(value),
    onSuccess: async () => {
      await afterReservesChanged(queryClient)
      toast.success('Plan enregistré')
      onClose()
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Chaque mois"
      actionLabel="Enregistrer"
      loading={save.isPending}
      disabled={cents === null || cents <= 0}
      onSubmit={() => save.mutate(cents)}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-amount`}>
          Mis de côté chaque mois
        </FieldLabel>
        <div className="flex items-center gap-2">
          <RoundKey
            label="− 50 €"
            tone="light"
            color={KEY_COLOR}
            disabled={(cents ?? 0) <= STEP_CENTS}
            onClick={() =>
              setAmount(
                centsToInput(Math.max(STEP_CENTS, (cents ?? 0) - STEP_CENTS)),
              )
            }
          >
            <MinusIcon />
          </RoundKey>
          <AmountField
            id={`${id}-amount`}
            groupClassName="flex-1"
            maxCents={LARGE_AMOUNT_CENTS}
            placeholder="0"
            value={amount}
            onValueChange={(typed) => setAmount(typed)}
          />
          <RoundKey
            label="+ 50 €"
            tone="filled"
            color={KEY_COLOR}
            onClick={() => setAmount(centsToInput((cents ?? 0) + STEP_CENTS))}
          >
            <PlusIcon />
          </RoundKey>
        </div>
      </Field>
      {plan.monthlyIsTarget &&
        plan.lastMoved !== null &&
        plan.lastMoved.movedCents > 0 && (
          <FormSheetMoreActions>
            <Button
              type="button"
              variant="secondary"
              outline
              disabled={save.isPending}
              onClick={() => save.mutate(null)}
            >
              Comme le mois dernier ·{' '}
              {formatWholeEuros(plan.lastMoved.movedCents)}
            </Button>
          </FormSheetMoreActions>
        )}
    </EnvelopeSheet>
  )
}
