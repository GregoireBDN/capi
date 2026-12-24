import { useQuery } from '@tanstack/react-query'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { useShareContacts } from '#/components/owed'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import type { NewSubscription } from './use-new-subscription'

/** The accounts a subscription can be charged to. */
function useBankAccounts(enabled: boolean): AccountDto[] {
  const accounts = useQuery({ ...accountsQuery, enabled })
  return (accounts.data ?? []).filter(
    (account) =>
      (account.type === 'checking' || account.type === 'savings') &&
      !account.balanceOnly &&
      account.archivedAt === null,
  )
}

/** What the draft's empty choices stand for, once the lists are known. */
export function useChoices({
  draft,
  enabled,
  categories,
}: {
  draft: NewSubscription
  enabled: boolean
  categories: readonly CategoryDto[]
}) {
  const accounts = useBankAccounts(enabled)
  const contacts = useShareContacts(enabled)
  const sharing = useModuleOn('shared-expenses')
  return {
    accounts,
    account:
      accounts.find((account) => account.id === draft.accountId) ??
      accounts.at(0),
    category: categories.find((category) =>
      draft.categoryId === null
        ? category.slug === 'subscriptions'
        : category.id === draft.categoryId,
    ),
    contacts: sharing
      ? (contacts.data ?? []).filter((contact) => !contact.archivedAt)
      : null,
  }
}

export type Choices = ReturnType<typeof useChoices>
