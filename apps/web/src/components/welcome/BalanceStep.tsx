import { parseAmountToCents } from '@capi/shared/amounts'
import { Button, FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { BigAmountField } from '#/components/amount'
import { FIRST_ACCOUNT_NAME } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { accountErrorMessage } from '#/components/account-core'
import { anotherAccount, makeAccount } from './first-account'
import { Later, StepTitle } from './parts'

const KIND_LABEL: Record<WelcomeAccountKind, string> = {
  checking: FIRST_ACCOUNT_NAME,
  savings: 'Livret',
}

/**
 * « Taper mon solde »: one figure, and the account is made for the user,
 * followed by its balance alone (« Solde seul », #775): no form, no file.
 * `another`: an account added after the first, of the kind chosen.
 */
export function BalanceStep({
  another,
  onDone,
}: {
  another?: WelcomeAccountKind
  onDone: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const cents = parseAmountToCents(typed)
  const kind = another ?? 'checking'
  const create = useMutation({
    mutationFn: (balanceCents: number) =>
      another
        ? anotherAccount(queryClient, another, balanceCents)
        : makeAccount(queryClient, {
            name: FIRST_ACCOUNT_NAME,
            type: 'checking',
            balanceCents,
          }),
    onSuccess: onDone,
  })
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (cents !== null) create.mutate(cents)
      }}
    >
      <StepTitle title="Ton solde aujourd’hui" note={KIND_LABEL[kind]} />
      <div className="card-surface rounded-card flex justify-center px-3 py-6">
        <BigAmountField
          id={id}
          label={`Solde, ${KIND_LABEL[kind]}`}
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
