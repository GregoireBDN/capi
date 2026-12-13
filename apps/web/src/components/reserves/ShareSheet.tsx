import { Button, Field, FieldLabel } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { ReserveDto } from '#/api/types.gen'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  centsToInput,
  parseEurosToCents,
} from '#/components/amount'
import {
  EnvelopeSheet,
  RoundKey,
  envelopeColor,
  envelopeErrorMessage,
} from '#/components/envelopes'
import { FormSheetMoreActions } from '#/components/sheets'
import { ROUTES } from '#/lib/routes'
import { reservesKey, setReserveAllocation } from './queries'

const STEP_CENTS = 10_00

/**
 * A reserve's part of each month (#1075): the amount with − / + by 10 €,
 * starting from what it gets now. « Automatique » gives the choice back to
 * the plan (its pace to its date, or what flows down to it); « Voir
 * l’enveloppe » opens the envelope (the row's tap sets the part, #1075 A).
 */
export function ShareSheet({
  reserve,
  onClose,
}: {
  reserve: ReserveDto | null
  onClose: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [amount, setAmount] = useState('')
  useEffect(() => {
    if (reserve) setAmount(centsToInput(reserve.plannedCents))
  }, [reserve])
  const cents = parseEurosToCents(amount)
  const save = useMutation({
    mutationFn: (value: number | null) =>
      setReserveAllocation(reserve!.envelopeId, value),
    onSuccess: (next) => {
      queryClient.setQueryData(reservesKey, next)
      onClose()
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })
  const color = reserve ? envelopeColor(reserve) : 'var(--primary)'

  return (
    <EnvelopeSheet
      open={reserve !== null}
      onOpenChange={(next) => !next && onClose()}
      title={reserve?.name ?? ''}
      actionLabel="Enregistrer"
      loading={save.isPending}
      disabled={cents === null || cents < 0}
      onSubmit={() => save.mutate(cents)}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-amount`}>Chaque mois</FieldLabel>
        <div className="flex items-center gap-2">
          <RoundKey
            label="− 10 €"
            tone="light"
            color={color}
            disabled={(cents ?? 0) <= 0}
            onClick={() =>
              setAmount(centsToInput(Math.max(0, (cents ?? 0) - STEP_CENTS)))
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
            label="+ 10 €"
            tone="filled"
            color={color}
            onClick={() => setAmount(centsToInput((cents ?? 0) + STEP_CENTS))}
          >
            <PlusIcon />
          </RoundKey>
        </div>
      </Field>
      {reserve && (
        <FormSheetMoreActions>
          <Button
            type="button"
            variant="secondary"
            outline
            onClick={() => {
              onClose()
              void navigate({
                to: ROUTES.envelope,
                params: { envelopeId: reserve.envelopeId },
              })
            }}
          >
            Voir l’enveloppe
          </Button>
          {reserve.shareIsOwn && (
            <Button
              type="button"
              variant="secondary"
              outline
              disabled={save.isPending}
              onClick={() => save.mutate(null)}
            >
              Automatique
            </Button>
          )}
        </FormSheetMoreActions>
      )}
    </EnvelopeSheet>
  )
}
