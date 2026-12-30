import {
  anotherAccountName,
  firstAccountOf,
  kindTakesStatement,
} from '@capi/shared/welcome'
import { moduleOfAccountType } from '@capi/shared/modules'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import type { QueryClient } from '@tanstack/react-query'
import { modulesControllerSwitch } from '#/api'
import {
  afterAccountsChanged,
  createAccount,
  saveSnapshot,
} from '#/components/account-core'
import { currentDay } from '@capi/shared/calendar'
import { accountsQuery, isImportedAccount } from '#/lib/queries'

/**
 * The account a first statement goes to: the user's checking account, made
 * now when there is none yet, at the bank chosen in « Ta banque ? ». A
 * savings account is never guessed.
 */
export async function firstAccountId(queryClient: QueryClient, bank?: string) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const checking = accounts.find(
    (account) => isImportedAccount(account) && account.type === 'checking',
  )
  if (checking) return checking.id
  return (await makeAccount(queryClient, firstAccountOf(bank))).id
}

/**
 * Another account of the user (« Ajouter un compte »): always a new one,
 * named by its kind, numbered when one of that name exists. An investment's
 * figure is its value today, typed like any other, and its module is
 * switched on first: its routes answer 404 without it, and « On garde
 * quoi ? » then shows it ticked.
 */
export async function anotherAccount(
  queryClient: QueryClient,
  kind: WelcomeAccountKind,
  balanceCents?: number,
) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const name = anotherAccountName(
    kind,
    accounts.map((account) => account.name),
  )
  if (kindTakesStatement(kind) || balanceCents === undefined) {
    return makeAccount(queryClient, { name, type: kind, balanceCents })
  }
  const module = moduleOfAccountType(kind)
  if (module) {
    await modulesControllerSwitch({
      body: { id: module, enabled: true },
      throwOnError: true,
    })
  }
  const created = await createAccount({ name, type: kind })
  await saveSnapshot(created.id, currentDay(), { valueCents: balanceCents })
  await afterAccountsChanged(queryClient)
  return created
}

interface NewAccount {
  name: string
  type: WelcomeAccountKind
  /** Its bank, as « Ta banque ? » names it. */
  institution?: string
  /** Followed by its balance alone (« Solde seul », #775). */
  balanceCents?: number
}

export async function makeAccount(
  queryClient: QueryClient,
  { balanceCents, ...account }: NewAccount,
) {
  const created = await createAccount({
    ...account,
    ...(balanceCents === undefined ? {} : { balanceOnly: true, balanceCents }),
  })
  await afterAccountsChanged(queryClient)
  return created
}
