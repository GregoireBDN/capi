import type { QueryClient } from '@tanstack/react-query'
import { afterAccountsChanged, createAccount } from '#/components/account-core'
import { accountsQuery, isImportedAccount } from '#/lib/queries'

/** The account the welcome makes for the user: no form first. */
export const FIRST_ACCOUNT_NAME = 'Compte courant'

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
  const created = await createAccount({
    name: FIRST_ACCOUNT_NAME,
    type: 'checking',
  })
  await afterAccountsChanged(queryClient)
  return created.id
}
