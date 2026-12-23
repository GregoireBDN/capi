import { Button } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { XIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/** The rows of one account, or all of them without a filter (#1277). */
export function ofAccount<T extends { accountId: string }>(
  rows: readonly T[],
  accountId: string | undefined,
): T[] {
  return rows.filter((row) => !accountId || row.accountId === accountId)
}

/** The account Abonnements is filtered on (#1277): a tap shows them all. */
export function AccountFilter({ name }: { name: string }) {
  return (
    <Button asChild size="sm" variant="secondary" className="max-w-full">
      <Link to={ROUTES.subscriptions} aria-label={`Retirer le filtre ${name}`}>
        <span className="truncate">{name}</span>
        <XIcon aria-hidden />
      </Link>
    </Button>
  )
}
