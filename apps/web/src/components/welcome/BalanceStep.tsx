import { parseAmountToCents } from '@capi/shared/amounts'
import { Button, FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { BigAmountField } from '#/components/amount'
import {
  accountErrorMessage,
  afterAccountsChanged,
  createAccount,
} from '#/components/account-core'
import { Later, StepTitle } from './parts'
import { FIRST_ACCOUNT_NAME } from './first-account'

/**
 * « Taper mon solde »: one figure, and the checking account is made for the
 * user, followed by its balance alone (« Solde seul », #775): no form, no
 * file.
 */
export function BalanceStep({ onDone }: { onDone: () => void }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const cents = parseAmountToCents(typed)
  const create = useMutation({
    mutationFn: (balanceCents: number) =>
      createAccount({
        name: FIRST_ACCOUNT_NAME,
        type: 'checking',
        balanceOnly: true,
        balanceCents,
      }),
    onSuccess: async () => {
      await afterAccountsChanged(queryClient)
      onDone()
    },
  })
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (cents !== null) create.mutate(cents)
      }}
    >
      <StepTitle title="Ton solde aujourd’hui" note={FIRST_ACCOUNT_NAME} />
      <div className="card-surface rounded-card flex justify-center px-3 py-6">
        <BigAmountField
          id={id}
          label="Solde du compte courant"
          value={typed}
          onValueChange={setTyped}
          error={create.isError ? 'error' : null}
        />
      </div>
      {create.isError && (
        <FieldError id={`${id}-error`} className="text-center">
          {accountErrorMessage(create.error)}
        </FieldError>
      )}
      <div className="mt-auto space-y-2 sm:mt-0">
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={cents === null}
          loading={create.isPending}
        >
          Continuer
        </Button>
        <Later />
      </div>
    </form>
  )
}
