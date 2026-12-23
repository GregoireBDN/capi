import { useNavigate } from '@tanstack/react-router'
import { LayersIcon } from 'lucide-react'
import type { AccountDto } from '#/api/types.gen'
import type { PageAction } from '#/components/app-shell'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

/** The rows of one account, or all of them without a filter (#1277). */
export function ofAccount<T extends { accountId: string }>(
  rows: readonly T[],
  accountId: string | undefined,
): T[] {
  return rows.filter((row) => !accountId || row.accountId === accountId)
}

/** The account Abonnements is filtered on, under the page's title (#1277). */
export function AccountLine({ account }: { account: AccountDto }) {
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[account.type]
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Icon aria-hidden className="size-4 shrink-0" style={{ color }} />
      <span className="truncate">{account.name}</span>
    </span>
  )
}

/** « Tous les comptes » in the page's « ⋮ » while filtered on one. */
export function useAllAccountsAction(
  accountId: string | undefined,
): PageAction[] {
  const navigate = useNavigate()
  if (!accountId) return []
  return [
    {
      label: 'Tous les comptes',
      icon: <LayersIcon />,
      onSelect: () => void navigate({ to: ROUTES.subscriptions, search: {} }),
    },
  ]
}
