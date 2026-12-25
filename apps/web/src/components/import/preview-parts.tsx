import { Link } from '@tanstack/react-router'
import { Amount, Badge } from '@capi/ui'
import { ArrowDownIcon, ArrowRightIcon } from 'lucide-react'
import type { ExistingTransactionDto, ImportPreviewRowDto } from '#/api'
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

/** The file row next to the stored transaction it may duplicate. */
export function ConflictCompare({
  row,
  fromBank = false,
}: {
  row: ImportPreviewRowDto
  /** Read from a connected bank, not from a file. */
  fromBank?: boolean
}) {
  const existing = row.existing
  const side = 'bg-muted/50 min-w-0 rounded-xl p-2.5'
  return (
    <div className="grid min-w-0 grid-cols-1 items-center gap-1.5 text-sm @md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className={side}>
        <p className="text-muted-foreground text-xs">
          {fromBank ? 'À la banque' : 'Dans le fichier'} ·{' '}
          {formatDate(row.bookingDate)}
        </p>
        <p className="truncate font-medium" title={row.rawLabel}>
          {row.rawLabel}
        </p>
        <Amount cents={row.amountCents} />
      </div>
      <ArrowDownIcon
        aria-hidden
        className="text-muted-foreground mx-auto size-4 @md:hidden"
      />
      <ArrowRightIcon
        aria-hidden
        className="text-muted-foreground hidden size-4 @md:block"
      />
      <div className={side}>
        {existing ? (
          <>
            <p className="text-muted-foreground text-xs">
              Déjà enregistrée · {formatDate(existing.bookingDate)}
            </p>
            <p className="truncate font-medium" title={existing.rawLabel}>
              {existing.rawLabel}
            </p>
            <Amount cents={existing.amountCents} />
          </>
        ) : (
          <p className="text-muted-foreground text-xs">
            Opération enregistrée introuvable
          </p>
        )}
      </div>
    </div>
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
