import { parseAmountToCents } from '@capi/shared/amounts'
import { Button, FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { BigAmountField } from '#/components/amount'
import {
  WELCOME_KIND_NAMES,
  firstAccountOf,
  kindTakesStatement,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { accountErrorMessage } from '#/components/account-core'
import { BankGuideList, BankGuideMark } from '#/components/bank-guide'
import type { GuideChoice } from '#/components/bank-guide'
import { forgetModules } from '#/lib/module-guard'
import { anotherAccount, makeAccount } from './first-account'
import { StepTitle } from './parts'

/**
 * « Taper mon solde »: the bank first (« Ta banque ? », the owner,
 * 2026-12-30), then one figure, and the account is made for the user at
 * that bank, followed by its balance alone (« Solde seul », #775): no
 * form, no file. `another`: an account added after the first, of the kind
 * chosen, no bank asked; an investment's figure is its value today.
 * « Retour » goes one screen back.
 */
export function BalanceStep({
  another,
  onDone,
  onBack,
}: {
  another?: WelcomeAccountKind
  onDone: () => void
  onBack: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [choice, setChoice] = useState<GuideChoice | null>(null)
  const cents = parseAmountToCents(typed)
  const kind = another ?? 'checking'
  const bank = kindTakesStatement(kind)
  /** What is typed: a balance, or what an investment is worth. */
  const held = bank || kind === 'meal_voucher'
  const kindName = WELCOME_KIND_NAMES[kind]
  /** The first account's bank, once chosen from those Capi knows. */
  const known = choice && choice !== 'other' ? choice : null
  const create = useMutation({
    mutationFn: (balanceCents: number) =>
      another
        ? anotherAccount(queryClient, another, balanceCents)
        : makeAccount(queryClient, {
            ...firstAccountOf(known?.name),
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
  if (!another && choice === null) {
    return (
      <>
        <StepTitle title="Ta banque ?" />
        <div className="welcome-card space-y-3">
          <BankGuideList onPick={setChoice} />
        </div>
        <div className="mt-auto sm:mt-0">
          <Button variant="secondary" size="lg" fullWidth onClick={onBack}>
            Retour
          </Button>
        </div>
      </>
    )
  }
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (cents !== null) create.mutate(cents)
      }}
    >
      {known ? (
        <StepTitle
          title={
            <span className="flex items-center gap-3">
              <BankGuideMark guide={known} />
              {known.name}
            </span>
          }
          note="Ton solde aujourd’hui"
        />
      ) : (
        <StepTitle
          title={held ? 'Ton solde aujourd’hui' : 'Sa valeur aujourd’hui'}
          note={kindName}
        />
      )}
      <div className="card-surface rounded-card flex justify-center px-3 py-6">
        <BigAmountField
          id={id}
          label={`${held ? 'Solde' : 'Valeur'}, ${kindName}`}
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
      {/* The way back on the left, the way on beside it, on every screen. */}
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          fullWidth
          disabled={create.isPending}
          onClick={another ? onBack : () => setChoice(null)}
        >
          Retour
        </Button>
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
