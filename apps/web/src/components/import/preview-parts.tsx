import { Link } from '@tanstack/react-router'
import { Badge } from '@capi/ui'
import type { ExistingTransactionDto } from '#/api'
import { ROUTES } from '#/lib/routes'
import { formatDate } from './format'
import { monthOf } from '@capi/shared/calendar'

/** A line typed in the preview in place of an unreadable one (#433). */
export function FixedBadge() {
  return (
    <Badge variant="secondary" outline>
      Corrigée
    </Badge>
  )
}

/**
 * The stored transaction a line matches (#433), with a link to it on the
 * Opérations page (its month and account, searched by its label).
 */
export function ExistingMatch({
  existing,
  accountId,
}: {
  existing: ExistingTransactionDto
  accountId: string
}) {
  return (
    <p className="text-muted-foreground flex flex-wrap items-baseline gap-x-2 text-xs">
      <span className="min-w-0 break-normal">
        Déjà enregistrée le {formatDate(existing.bookingDate)} : «{' '}
        {existing.rawLabel} »
      </span>
      <Link
        to={ROUTES.transactions}
        search={{
          month: monthOf(existing.bookingDate),
          account: accountId,
          q: existing.rawLabel,
        }}
        className="text-foreground underline underline-offset-2"
      >
        Voir l’opération
      </Link>
    </p>
  )
}
