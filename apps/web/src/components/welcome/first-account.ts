import { FIRST_ACCOUNT_NAME, anotherAccountName } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import type { QueryClient } from '@tanstack/react-query'
import { afterAccountsChanged, createAccount } from '#/components/account-core'
import { accountsQuery, isImportedAccount } from '#/lib/queries'

/**
 * The account a first statement goes to: the user's checking account, made
 * now when there is none yet. A savings account is never guessed.
 */
export async function firstAccountId(queryClient: QueryClient) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const checking = accounts.find(
    (account) => isImportedAccount(account) && account.type === 'checking',
  )
  if (checking) return checking.id
  return (
    await makeAccount(queryClient, {
      name: FIRST_ACCOUNT_NAME,
      type: 'checking',
    })
  ).id
}

/**
 * Another account of the user (« Ajouter un compte »): always a new one,
 * named by its kind, numbered when one of that name exists.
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
  return makeAccount(queryClient, { name, type: kind, balanceCents })
}

interface NewAccount {
  name: string
  type: WelcomeAccountKind
  /** Followed by its balance alone (« Solde seul », #775). */
  balanceCents?: number
}

export async function makeAccount(
  queryClient: QueryClient,
  { name, type, balanceCents }: NewAccount,
) {
  const created = await createAccount({
    name,
    type,
    ...(balanceCents === undefined ? {} : { balanceOnly: true, balanceCents }),
  })
  await afterAccountsChanged(queryClient)
  return created
}
