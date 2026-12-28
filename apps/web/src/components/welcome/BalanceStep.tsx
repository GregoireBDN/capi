import { parseAmountToCents } from '@capi/shared/amounts'
import { Button, FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { BigAmountField } from '#/components/amount'
import {
  FIRST_ACCOUNT_NAME,
  WELCOME_KIND_NAMES,
  kindTakesStatement,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { accountErrorMessage } from '#/components/account-core'
import { forgetModules } from '#/lib/module-guard'
import { anotherAccount, makeAccount } from './first-account'
import { StepTitle } from './parts'

/**
 * « Taper mon solde »: one figure, and the account is made for the user,
 * followed by its balance alone (« Solde seul », #775): no form, no file.
 * `another`: an account added after the first, of the kind chosen; an
 * investment's figure is its value today.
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
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const cents = parseAmountToCents(typed)
  const kind = another ?? 'checking'
  const bank = kindTakesStatement(kind)
  const kindName = WELCOME_KIND_NAMES[kind]
  const create = useMutation({
    mutationFn: (balanceCents: number) =>
      another
        ? anotherAccount(queryClient, another, balanceCents)
        : makeAccount(queryClient, {
            name: FIRST_ACCOUNT_NAME,
            type: 'checking',
            balanceCents,
          }),
    onSuccess: async () => {
      if (!bank) {
        // An investment switched its module on: the app reads it again.
        forgetModules()
        await router.invalidate()
      }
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
      <StepTitle
        title={bank ? 'Ton solde aujourd’hui' : 'Sa valeur aujourd’hui'}
        note={kindName}
      />
      <div className="card-surface rounded-card flex justify-center px-3 py-6">
        <BigAmountField
          id={id}
          label={`${bank ? 'Solde' : 'Valeur'}, ${kindName}`}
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
      </div>
    </form>
  )
}
